import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  EMPTY_STATUS,
  acceptanceUrl,
  sanitizeReturnPath,
  LegalAcceptanceError,
  getAcceptanceStatus,
  getPendingAcceptances,
  acceptanceMetaFromRequest,
  computeRenderedText,
  recordAcceptance,
} from "@/lib/legal/acceptance";
import { legalTextHash, renderLegal } from "@/lib/legal/render";
import { systemRoleId } from "@/lib/permissions/db";
import { toLegalValues } from "@/lib/legal/variables";
import {
  fillLegalSettings,
  makeLegalAcceptance,
  makeLegalVersion,
  makeOrg,
  makeStaff,
  makeUser,
  seedFactories,
} from "@/test/factories";

beforeEach(() => seedFactories(4701));

const emptyValues = toLegalValues(null);

describe("computeRenderedText", () => {
  it("résout les variables et renvoie le hash du socle", () => {
    const values = { ...emptyValues, "editeur.denomination": "Acme" };
    const r = computeRenderedText("Éditeur : {{editeur.denomination}}", values);
    expect(r.content).toBe("Éditeur : Acme");
    expect(r.sha256).toBe(legalTextHash(renderLegal("Éditeur : {{editeur.denomination}}", values).text));
  });

  it("hash stable pour un même texte, différent si une valeur change", () => {
    const a = computeRenderedText("{{editeur.denomination}}", { ...emptyValues, "editeur.denomination": "A" });
    const b = computeRenderedText("{{editeur.denomination}}", { ...emptyValues, "editeur.denomination": "A" });
    const c = computeRenderedText("{{editeur.denomination}}", { ...emptyValues, "editeur.denomination": "B" });
    expect(a.sha256).toBe(b.sha256);
    expect(a.sha256).not.toBe(c.sha256);
  });

  it("refuse une variable inconnue ou vide", () => {
    expect(() => computeRenderedText("{{inconnue}}", emptyValues)).toThrowError(LegalAcceptanceError);
    expect(() => computeRenderedText("{{contact.email}}", emptyValues)).toThrowError(
      expect.objectContaining({ code: "TEXT_UNRESOLVED" }),
    );
  });
});

describe("acceptanceMetaFromRequest", () => {
  it("en-têtes absents : null", () => {
    expect(acceptanceMetaFromRequest(new Request("http://x"))).toEqual({ ipAddress: null, userAgent: null });
  });

  it("premier x-forwarded-for, sinon x-real-ip, tronqués", () => {
    const a = acceptanceMetaFromRequest(
      new Request("http://x", { headers: { "x-forwarded-for": " 1.2.3.4 , 5.6.7.8", "user-agent": "u".repeat(600) } }),
    );
    expect(a.ipAddress).toBe("1.2.3.4");
    expect(a.userAgent).toHaveLength(512);
    const b = acceptanceMetaFromRequest(new Request("http://x", { headers: { "x-real-ip": "9".repeat(60) } }));
    expect(b.ipAddress).toHaveLength(45);
  });
});

describe("recordAcceptance", () => {
  it("écrit texte, acceptation et audit ; scopeKey vide pour terms", async () => {
    await fillLegalSettings();
    const user = await makeUser();
    const version = await makeLegalVersion("terms", { body: "CGU {{contact.email}}" });
    const settings = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    const expected = computeRenderedText(version.body, toLegalValues(settings));

    const res = await recordAcceptance(prisma, {
      userId: user.id,
      versionId: version.id,
      expectedHash: expected.sha256,
      meta: { ipAddress: "1.2.3.4", userAgent: "UA" },
    });
    expect(res.created).toBe(true);
    expect(res.renderedTextHash).toBe(expected.sha256);

    const row = await prisma.legalAcceptance.findUniqueOrThrow({ where: { id: res.acceptanceId } });
    expect(row).toMatchObject({ scopeKey: "", orgId: null, ipAddress: "1.2.3.4", userAgent: "UA" });
    expect((await prisma.legalRenderedText.findUniqueOrThrow({ where: { sha256: expected.sha256 } })).content).toBe(expected.content);
    const log = await prisma.activityLog.findFirstOrThrow({ where: { type: "LEGAL_TERMS_ACCEPTED" } });
    expect(log).toMatchObject({ userId: user.id, ipAddress: "1.2.3.4", userAgent: "UA", orgId: null });
    expect(log.details).toMatchObject({ documentKey: "terms", number: 1, renderedTextHash: expected.sha256 });
  });

  it("texte rendu dédoublonné entre deux utilisateurs, second appel idempotent", async () => {
    await fillLegalSettings();
    const u1 = await makeUser();
    const u2 = await makeUser();
    const version = await makeLegalVersion("terms", { body: "Texte fixe" });
    const a = await recordAcceptance(prisma, { userId: u1.id, versionId: version.id });
    await recordAcceptance(prisma, { userId: u2.id, versionId: version.id });
    expect(await prisma.legalRenderedText.count()).toBe(1);
    const again = await recordAcceptance(prisma, { userId: u1.id, versionId: version.id });
    expect(again).toEqual({ acceptanceId: a.acceptanceId, renderedTextHash: a.renderedTextHash, created: false });
    expect(await prisma.legalAcceptance.count()).toBe(2);
    expect(await prisma.activityLog.count({ where: { type: "LEGAL_TERMS_ACCEPTED" } })).toBe(2);
  });

  it("service-terms : scopeKey = orgId, audit avec orgId", async () => {
    await fillLegalSettings();
    const user = await makeUser();
    const org = await makeOrg();
    const version = await makeLegalVersion("service-terms", { body: "CS" });
    const res = await recordAcceptance(prisma, { userId: user.id, versionId: version.id, orgId: org.id });
    const row = await prisma.legalAcceptance.findUniqueOrThrow({ where: { id: res.acceptanceId } });
    expect(row).toMatchObject({ scopeKey: org.id, orgId: org.id });
    expect((await prisma.activityLog.findFirstOrThrow({ where: { type: "LEGAL_TERMS_ACCEPTED" } })).orgId).toBe(org.id);
  });

  it("refuse les cas incohérents", async () => {
    await fillLegalSettings();
    const user = await makeUser();
    const org = await makeOrg();
    const terms = await makeLegalVersion("terms", { body: "x" });
    const service = await makeLegalVersion("service-terms", { body: "x" });
    const privacy = await makeLegalVersion("privacy", { body: "x" });
    const cancelled = await makeLegalVersion("terms", { body: "x", cancelledAt: new Date() });

    const code = async (input: Parameters<typeof recordAcceptance>[1]) =>
      recordAcceptance(prisma, input).then(
        () => "ok",
        (e: LegalAcceptanceError) => e.code,
      );
    expect(await code({ userId: user.id, versionId: service.id })).toBe("NOT_ACCEPTABLE");
    expect(await code({ userId: user.id, versionId: terms.id, orgId: org.id })).toBe("NOT_ACCEPTABLE");
    expect(await code({ userId: user.id, versionId: privacy.id })).toBe("NOT_ACCEPTABLE");
    expect(await code({ userId: user.id, versionId: cancelled.id })).toBe("VERSION_NOT_FOUND");
    expect(await code({ userId: user.id, versionId: "inconnue" })).toBe("VERSION_NOT_FOUND");
    expect(await code({ userId: user.id, versionId: terms.id, expectedHash: "0".repeat(64) })).toBe("TEXT_CHANGED");
    expect(await prisma.legalAcceptance.count()).toBe(0);
  });

  it("clé de document inconnue en base : NOT_ACCEPTABLE", async () => {
    const user = await makeUser();
    const odd = await prisma.legalDocumentVersion.create({
      data: { documentKey: "autre", number: 1, body: "x", change: "MAJOR", effectiveAt: new Date() },
    });
    await expect(recordAcceptance(prisma, { userId: user.id, versionId: odd.id })).rejects.toMatchObject({
      code: "NOT_ACCEPTABLE",
    });
  });

  it("texte non résoluble : TEXT_UNRESOLVED", async () => {
    await prisma.platformSettings.deleteMany();
    const user = await makeUser();
    const version = await makeLegalVersion("terms", { body: "{{contact.email}}" });
    await expect(recordAcceptance(prisma, { userId: user.id, versionId: version.id })).rejects.toMatchObject({
      code: "TEXT_UNRESOLVED",
    });
  });

  it("le rollback de la transaction englobante n'écrit rien", async () => {
    await fillLegalSettings();
    const user = await makeUser();
    const version = await makeLegalVersion("terms", { body: "Rollback" });
    await expect(
      prisma.$transaction(async (tx) => {
        await recordAcceptance(tx, { userId: user.id, versionId: version.id });
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    expect(await prisma.legalAcceptance.count()).toBe(0);
    expect(await prisma.legalRenderedText.count()).toBe(0);
    expect(await prisma.activityLog.count({ where: { type: "LEGAL_TERMS_ACCEPTED" } })).toBe(0);
  });
});

describe("getAcceptanceStatus", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  const past = new Date("2026-12-01T00:00:00Z");
  const future = new Date("2026-12-20T00:00:00Z");

  it("staff exempté, utilisateur introuvable : statut vide", async () => {
    await makeLegalVersion("terms", { effectiveAt: past });
    const staff = await makeStaff("SUPER_ADMIN");
    expect(await getAcceptanceStatus(staff.id, now)).toEqual(EMPTY_STATUS);
    expect(await getAcceptanceStatus("inconnu", now)).toEqual(EMPTY_STATUS);
  });

  it("rien d'exigé sans version ; now par défaut", async () => {
    const user = await makeUser();
    expect(await getAcceptanceStatus(user.id)).toEqual(EMPTY_STATUS);
    expect(await getPendingAcceptances(user.id, now)).toEqual([]);
  });

  it("INITIAL ignorée par défaut, comptée avec includeInitial", async () => {
    const user = await makeUser();
    const v = await makeLegalVersion("terms", { change: "INITIAL", effectiveAt: past });
    expect((await getAcceptanceStatus(user.id, now)).blocking).toEqual([]);
    const pending = await getPendingAcceptances(user.id, now, { includeInitial: true });
    expect(pending).toEqual([
      { documentKey: "terms", versionId: v.id, versionNumber: 1, change: "INITIAL", effectiveAt: past, orgId: null, orgName: null },
    ]);
  });

  it("MAJOR non acceptée bloque ; acceptée, ou version supérieure acceptée, non", async () => {
    const user = await makeUser();
    const v1 = await makeLegalVersion("terms", { effectiveAt: past });
    expect((await getAcceptanceStatus(user.id, now)).blocking.map((p) => p.versionId)).toEqual([v1.id]);
    await makeLegalAcceptance({ userId: user.id, versionId: v1.id });
    expect((await getAcceptanceStatus(user.id, now)).blocking).toEqual([]);
  });

  it("acceptation d'un numéro supérieur (anticipée) satisfait la version exigée", async () => {
    const user = await makeUser();
    await makeLegalVersion("terms", { effectiveAt: past });
    const next = await makeLegalVersion("terms", { effectiveAt: future });
    await makeLegalAcceptance({ userId: user.id, versionId: next.id });
    const s = await getAcceptanceStatus(user.id, now);
    expect(s.blocking).toEqual([]);
    expect(s.upcoming).toEqual([]);
  });

  it("une correction MINOR après un MAJOR accepté ne redemande rien", async () => {
    const user = await makeUser();
    const v1 = await makeLegalVersion("terms", { effectiveAt: past });
    await makeLegalAcceptance({ userId: user.id, versionId: v1.id });
    await makeLegalVersion("terms", { change: "MINOR", effectiveAt: past });
    expect((await getAcceptanceStatus(user.id, now)).blocking).toEqual([]);
  });

  it("version à venir : upcoming puis blocking à l'entrée en vigueur ; MINOR à venir ignorée", async () => {
    const user = await makeUser();
    const v1 = await makeLegalVersion("terms", { effectiveAt: past });
    await makeLegalAcceptance({ userId: user.id, versionId: v1.id });
    const v2 = await makeLegalVersion("terms", { effectiveAt: future });
    const before = await getAcceptanceStatus(user.id, now);
    expect(before.blocking).toEqual([]);
    expect(before.upcoming.map((p) => p.versionId)).toEqual([v2.id]);
    const after = await getAcceptanceStatus(user.id, new Date("2026-12-21T00:00:00Z"));
    expect(after.blocking.map((p) => p.versionId)).toEqual([v2.id]);
    expect(after.upcoming).toEqual([]);

    const minorUser = await makeUser();
    await makeLegalVersion("terms", { change: "MINOR", effectiveAt: new Date("2027-01-01T00:00:00Z") });
    expect((await getAcceptanceStatus(minorUser.id, now)).upcoming.map((p) => p.versionId)).toEqual([v2.id]);
  });

  async function join(userId: string, orgId: string, kind: "OWNER" | "MANAGER" | "LEGACY_OWNER") {
    if (kind === "LEGACY_OWNER") {
      await prisma.orgMembership.create({ data: { userId, orgId, roleId: null, role: "OWNER" } });
      return;
    }
    const roleId = await systemRoleId(prisma, kind);
    await prisma.orgMembership.create({ data: { userId, orgId, roleId, role: kind } });
  }

  it("propriétaire de deux organisations : une entrée par organisation, triées par nom", async () => {
    const owner = await makeUser();
    const orgB = await makeOrg({ name: "Beta" });
    const orgA = await makeOrg({ name: "Alpha" });
    await join(owner.id, orgB.id, "OWNER");
    await join(owner.id, orgA.id, "LEGACY_OWNER");
    const terms = await makeLegalVersion("terms", { effectiveAt: past });
    const v = await makeLegalVersion("service-terms", { effectiveAt: past });
    const s = await getAcceptanceStatus(owner.id, now);
    expect(s.blocking.map((p) => [p.documentKey, p.orgName, p.orgId])).toEqual([
      ["terms", null, null],
      ["service-terms", "Alpha", orgA.id],
      ["service-terms", "Beta", orgB.id],
    ]);
    expect(s.blocking[0]!.versionId).toBe(terms.id);
    expect(s.blocking[1]!.versionId).toBe(v.id);
    expect(s.waitingOrgs).toEqual([]);
  });

  it("l'acceptation d'un autre propriétaire lève l'exigence pour tous ; un propriétaire ajouté ensuite n'est pas bloqué", async () => {
    const org = await makeOrg();
    const first = await makeUser();
    const second = await makeUser();
    await join(first.id, org.id, "OWNER");
    await join(second.id, org.id, "OWNER");
    const v = await makeLegalVersion("service-terms", { effectiveAt: past });
    expect((await getAcceptanceStatus(second.id, now)).blocking).toHaveLength(1);
    await makeLegalAcceptance({ userId: first.id, versionId: v.id, orgId: org.id });
    expect((await getAcceptanceStatus(second.id, now)).blocking).toEqual([]);
    const late = await makeUser();
    await join(late.id, org.id, "OWNER");
    expect((await getAcceptanceStatus(late.id, now)).blocking).toEqual([]);
  });

  it("organisation archivée ignorée", async () => {
    const org = await makeOrg({ archived: true });
    const owner = await makeUser();
    await join(owner.id, org.id, "OWNER");
    await makeLegalVersion("service-terms", { effectiveAt: past });
    expect(await getAcceptanceStatus(owner.id, now)).toEqual(EMPTY_STATUS);
  });

  it("membre non propriétaire : waitingOrgs, rien en blocking ; vide une fois acceptée ; vide avec includeInitial", async () => {
    const org = await makeOrg({ name: "Gamma" });
    const member = await makeUser();
    await join(member.id, org.id, "MANAGER");
    const v = await makeLegalVersion("service-terms", { effectiveAt: past });
    const s = await getAcceptanceStatus(member.id, now);
    expect(s.blocking).toEqual([]);
    expect(s.waitingOrgs).toEqual([{ orgId: org.id, orgName: "Gamma" }]);
    expect((await getAcceptanceStatus(member.id, now, { includeInitial: true })).waitingOrgs).toEqual([]);
    const owner = await makeUser();
    await makeLegalAcceptance({ userId: owner.id, versionId: v.id, orgId: org.id });
    expect((await getAcceptanceStatus(member.id, now)).waitingOrgs).toEqual([]);
  });

  it("plusieurs organisations en attente : triées par nom", async () => {
    const member = await makeUser();
    const orgB = await makeOrg({ name: "Zeta" });
    const orgA = await makeOrg({ name: "Eta" });
    await join(member.id, orgB.id, "MANAGER");
    await join(member.id, orgA.id, "MANAGER");
    await makeLegalVersion("service-terms", { effectiveAt: past });
    expect((await getAcceptanceStatus(member.id, now)).waitingOrgs.map((o) => o.orgName)).toEqual(["Eta", "Zeta"]);
  });

  it("version annulée ignorée", async () => {
    const user = await makeUser();
    await makeLegalVersion("terms", { effectiveAt: past, cancelledAt: past });
    expect(await getAcceptanceStatus(user.id, now)).toEqual(EMPTY_STATUS);
  });

  it("conditions de service à venir pour un propriétaire : upcoming", async () => {
    const org = await makeOrg({ name: "Delta" });
    const owner = await makeUser();
    await join(owner.id, org.id, "OWNER");
    const v = await makeLegalVersion("service-terms", { effectiveAt: future });
    const s = await getAcceptanceStatus(owner.id, now);
    expect(s.blocking).toEqual([]);
    expect(s.upcoming.map((p) => [p.versionId, p.orgId, p.orgName])).toEqual([[v.id, org.id, "Delta"]]);
  });
});

describe("sanitizeReturnPath / acceptanceUrl", () => {
  it.each([
    "//evil.com",
    "https://evil.com",
    "/\\evil",
    "/\t/evil.com",
    "/\n/evil.com",
    "/a/b\\c",
    "javascript:alert(1)",
    "",
    null,
    undefined,
    "/conditions/accepter?retour=%2Fselect",
    "/conditions",
    "/api/x",
    "/login",
    "/login?callbackUrl=/x",
  ])("%s retombe sur /select", (value) => {
    expect(sanitizeReturnPath(value)).toBe("/select");
  });

  it("conserve un chemin interne, y compris /conditions-de-service", () => {
    expect(sanitizeReturnPath("/org/abc/events?page=2")).toBe("/org/abc/events?page=2");
    expect(sanitizeReturnPath("/conditions-de-service")).toBe("/conditions-de-service");
  });

  it("encode le retour", () => {
    expect(acceptanceUrl("/a?x=1&y=2")).toBe("/conditions/accepter?retour=%2Fa%3Fx%3D1%26y%3D2");
    expect(acceptanceUrl("//evil")).toBe("/conditions/accepter?retour=%2Fselect");
  });
});
