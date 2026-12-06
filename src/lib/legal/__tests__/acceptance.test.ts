import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  LegalAcceptanceError,
  acceptanceMetaFromRequest,
  computeRenderedText,
  recordAcceptance,
} from "@/lib/legal/acceptance";
import { legalTextHash, renderLegal } from "@/lib/legal/render";
import { toLegalValues } from "@/lib/legal/variables";
import { fillLegalSettings, makeLegalVersion, makeOrg, makeUser, seedFactories } from "@/test/factories";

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
