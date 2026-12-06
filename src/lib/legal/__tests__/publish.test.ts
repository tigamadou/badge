import { describe, it, expect, vi, afterEach } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  fillLegalSettings, makeLegalAcceptance, makeLegalDraft, makeLegalVersion, makeStaff, makeUser, seedFactories,
} from "@/test/factories";
import { defaultEffectiveAt, minEffectiveAt } from "../dates";
import { getCurrentVersion, getRequiredVersion, getUpcomingVersion } from "../versions-read";
import { saveDraft } from "../drafts";
import * as notify from "../notify";
import {
  cancelVersion, countAcceptancesByVersion, getVersionDto, listDocumentOverview, listVersionDtos,
  publishVersion, LegalPublishError,
} from "../publish";

seedFactories(4702);
afterEach(() => vi.restoreAllMocks());

const NOW = new Date("2026-12-10T10:00:00Z");
const DAY = 86_400_000;
const verified = { emailVerifiedAt: new Date() };

const upcoming = (key: "terms" | "service-terms" = "terms") =>
  makeLegalVersion(key, { effectiveAt: new Date(NOW.getTime() + 5 * DAY), publishedAt: NOW });

async function actor() {
  return { userId: (await makeStaff("SUPER_ADMIN")).id };
}
const rejects = (p: Promise<unknown>, code: string, details?: object) =>
  expect(p).rejects.toMatchObject({ code, ...(details ? { details: expect.objectContaining(details) } : {}) });

describe("publishVersion : documents informatifs", () => {
  it("correction mineure : numéro suivant, en vigueur, aucun job", async () => {
    await makeLegalVersion("privacy", { body: "v1" });
    await makeLegalDraft("privacy", { body: "Texte corrigé" });
    await makeUser(verified);
    const { version, emailsEnqueued } = await publishVersion("privacy", { change: "MINOR" }, await actor(), NOW);
    expect(version).toMatchObject({ number: 2, change: "MINOR", effectiveAt: NOW.toISOString(), notifyByEmail: false, emailsEnqueuedAt: null, status: "CURRENT" });
    expect(emailsEnqueued).toBe(0);
    expect(await prisma.job.count()).toBe(0);
    expect((await getVersionDto("privacy", 2, NOW)).body).toBe("Texte corrigé");
  });

  it("MAJOR sans e-mail par défaut, avec e-mail sur demande", async () => {
    await makeLegalDraft("cookies", { body: "A" });
    const a = await actor();
    expect((await publishVersion("cookies", { change: "MAJOR" }, a, NOW)).version.notifyByEmail).toBe(false);
    await makeUser(verified);
    const second = await publishVersion("cookies", { change: "MAJOR", notifyByEmail: true }, a, new Date(NOW.getTime() + 1000));
    expect(second.emailsEnqueued).toBe(1);
    expect(second.version.emailsEnqueuedAt).not.toBeNull();
    expect(await prisma.job.count()).toBe(1);
  });

  it("refuse une date d'entrée en vigueur", async () => {
    await makeLegalDraft("cookies", { body: "A" });
    await rejects(publishVersion("cookies", { change: "MAJOR", effectiveAt: new Date(NOW.getTime() + 9 * DAY) }, await actor(), NOW), "EFFECTIVE_DATE");
  });
});

describe("publishVersion : documents à accepter", () => {
  it("MAJOR : date par défaut à J+30, e-mail forcé, jobs créés", async () => {
    await makeLegalDraft("terms", { body: "CGU" });
    await makeUser(verified);
    const { version, emailsEnqueued } = await publishVersion("terms", { change: "MAJOR" }, await actor(), NOW);
    expect(version.effectiveAt).toBe(defaultEffectiveAt(NOW).toISOString());
    expect(version).toMatchObject({ status: "UPCOMING", notifyByEmail: true });
    expect(version.emailsEnqueuedAt).not.toBeNull();
    expect(emailsEnqueued).toBe(1);
    expect(await prisma.job.count()).toBe(1);
  });

  it("MAJOR : date fournie acceptée dès minuit local du lendemain, refusée avant (même à 23 h 59 locales)", async () => {
    await makeLegalDraft("terms", { body: "CGU" });
    const a = await actor();
    const late = new Date("2026-12-10T22:59:00Z"); // 23 h 59 à Porto-Novo
    const min = minEffectiveAt(late);
    await rejects(publishVersion("terms", { change: "MAJOR", effectiveAt: new Date(min.getTime() - 1) }, a, late), "EFFECTIVE_DATE");
    await rejects(publishVersion("terms", { change: "MAJOR", effectiveAt: late }, a, late), "EFFECTIVE_DATE");
    const ok = await publishVersion("terms", { change: "MAJOR", effectiveAt: min }, a, late);
    expect(ok.version.effectiveAt).toBe(min.toISOString());
  });

  it("MAJOR : notifyByEmail est forcé même si faux au niveau lib", async () => {
    await makeLegalDraft("terms", { body: "CGU" });
    const { version } = await publishVersion("terms", { change: "MAJOR", notifyByEmail: false }, await actor(), NOW);
    expect(version.notifyByEmail).toBe(true);
  });

  it("MINOR : refuse une date ou un e-mail", async () => {
    await makeLegalDraft("terms", { body: "CGU" });
    const a = await actor();
    await rejects(publishVersion("terms", { change: "MINOR", effectiveAt: NOW }, a, NOW), "EFFECTIVE_DATE", { field: "effectiveAt" });
    await rejects(publishVersion("terms", { change: "MINOR", notifyByEmail: true }, a, NOW), "EFFECTIVE_DATE", { field: "notifyByEmail" });
    expect(await prisma.legalDocumentVersion.count()).toBe(0);
  });
});

describe("publishVersion : refus sans effet", () => {
  it("clé inconnue", async () => {
    await rejects(publishVersion("nope", { change: "MINOR" }, await actor(), NOW), "NOT_FOUND");
  });

  it("corps vide, variable inconnue, variable vide", async () => {
    const a = await actor();
    await rejects(publishVersion("terms", { change: "MINOR" }, a, NOW), "EMPTY_BODY");
    await makeLegalDraft("terms", { body: "   " });
    await rejects(publishVersion("terms", { change: "MINOR" }, a, NOW), "EMPTY_BODY");
    await fillLegalSettings({ editeurForme: "" });
    await prisma.legalDocumentDraft.update({ where: { documentKey: "terms" }, data: { body: "{{x.y}} {{editeur.forme}}" } });
    await rejects(publishVersion("terms", { change: "MINOR" }, a, NOW), "VARIABLES", { unknown: ["x.y"], empty: ["editeur.forme"] });
    expect(await prisma.legalDocumentVersion.count()).toBe(0);
    expect(await prisma.activityLog.count({ where: { type: "LEGAL_VERSION_PUBLISHED" } })).toBe(0);
  });

  it("repart de la dernière version quand le brouillon manque", async () => {
    await makeLegalVersion("cookies", { body: "Corps" });
    const { version } = await publishVersion("cookies", { change: "MINOR" }, await actor(), NOW);
    expect((await getVersionDto("cookies", version.number, NOW)).body).toBe("Corps");
  });

  it("refuse une deuxième version à venir, même mineure ; republication après annulation", async () => {
    await makeLegalDraft("terms", { body: "CGU" });
    const a = await actor();
    const first = await publishVersion("terms", { change: "MAJOR" }, a, NOW);
    await rejects(publishVersion("terms", { change: "MINOR" }, a, NOW), "UPCOMING_EXISTS", { number: 1, effectiveAt: first.version.effectiveAt });
    await cancelVersion("terms", 1, a, NOW);
    const again = await publishVersion("terms", { change: "MAJOR" }, a, NOW);
    expect(again.version.number).toBe(2);
    expect((await listVersionDtos("terms", NOW)).map((v) => [v.number, v.status])).toEqual([[2, "UPCOMING"], [1, "CANCELLED"]]);
  });

  it("deux publications concurrentes : une seule réussit", async () => {
    await makeLegalDraft("cookies", { body: "A" });
    const a = await actor();
    const results = await Promise.allSettled([
      publishVersion("cookies", { change: "MINOR" }, a, NOW),
      publishVersion("cookies", { change: "MINOR" }, a, NOW),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const failure = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(failure.reason).toBeInstanceOf(LegalPublishError);
    expect(failure.reason.code).toBe("CONCURRENT");
    expect(await prisma.legalDocumentVersion.count()).toBe(1);
  });

  it("relance une erreur inattendue et annule la version si l'enfilement échoue", async () => {
    await makeLegalDraft("terms", { body: "CGU" });
    vi.spyOn(notify, "enqueueVersionNotice").mockRejectedValueOnce(new Error("jobs"));
    await expect(publishVersion("terms", { change: "MAJOR" }, await actor(), NOW)).rejects.toThrow("jobs");
    expect(await prisma.legalDocumentVersion.count()).toBe(0);
  });
});

describe("audit et immuabilité", () => {
  it("audit sans adresse de destinataire", async () => {
    await makeLegalDraft("terms", { body: "CGU" });
    const user = await makeUser(verified);
    const a = await actor();
    const { version } = await publishVersion("terms", { change: "MAJOR" }, a, NOW);
    const log = await prisma.activityLog.findFirstOrThrow({ where: { type: "LEGAL_VERSION_PUBLISHED" } });
    expect(log).toMatchObject({ userId: a.userId, targetId: version.id });
    expect(log.details).toMatchObject({ key: "terms", number: 1, change: "MAJOR", notifyByEmail: true, recipients: 1 });
    expect(JSON.stringify(log.details)).not.toContain(user.email);
  });

  it("le corps d'une version publiée ne change pas quand le brouillon change", async () => {
    const a = await actor();
    await saveDraft("cookies", "Avant", a);
    await publishVersion("cookies", { change: "MINOR" }, a, NOW);
    await saveDraft("cookies", "Après", a);
    expect((await getVersionDto("cookies", 1, NOW)).body).toBe("Avant");
  });
});

describe("cancelVersion", () => {
  it("annule avant l'entrée en vigueur, audit, la précédente redevient exigée", async () => {
    const previous = await makeLegalVersion("terms", { change: "INITIAL", effectiveAt: new Date(NOW.getTime() - DAY) });
    const next = await upcoming();
    expect((await getUpcomingVersion("terms", NOW))?.id).toBe(next.id);
    const dto = await cancelVersion("terms", next.number, await actor(), NOW);
    expect(dto).toMatchObject({ status: "CANCELLED", cancelledAt: NOW.toISOString() });
    expect(await getUpcomingVersion("terms", NOW)).toBeNull();
    expect((await getRequiredVersion("terms", NOW))?.id).toBe(previous.id);
    const log = await prisma.activityLog.findFirstOrThrow({ where: { type: "LEGAL_VERSION_CANCELLED" } });
    expect(log.details).toMatchObject({ key: "terms", number: next.number, change: "MAJOR" });
    expect(await prisma.job.count()).toBe(0);
  });

  it("refuse inconnue, en vigueur, déjà annulée, avec acceptations", async () => {
    const a = await actor();
    await rejects(cancelVersion("nope", 1, a, NOW), "NOT_FOUND");
    await rejects(cancelVersion("terms", 9, a, NOW), "NOT_FOUND");
    const inForce = await makeLegalVersion("terms", { effectiveAt: new Date(NOW.getTime() - DAY) });
    await rejects(cancelVersion("terms", inForce.number, a, NOW), "CANCEL_NOT_ALLOWED", { reason: "IN_FORCE" });
    const next = await upcoming();
    await cancelVersion("terms", next.number, a, NOW);
    await rejects(cancelVersion("terms", next.number, a, NOW), "CANCEL_NOT_ALLOWED", { reason: "ALREADY_CANCELLED" });
    const accepted = await upcoming();
    await makeLegalAcceptance({ userId: (await makeUser()).id, versionId: accepted.id });
    await rejects(cancelVersion("terms", accepted.number, a, NOW), "CANCEL_NOT_ALLOWED", { reason: "HAS_ACCEPTANCES" });
    expect((await prisma.legalDocumentVersion.findUniqueOrThrow({ where: { id: accepted.id } })).cancelledAt).toBeNull();
  });
});

describe("lecture d'administration", () => {
  it("status cohérent avec getCurrentVersion / getUpcomingVersion", async () => {
    const past1 = await makeLegalVersion("terms", { effectiveAt: new Date(NOW.getTime() - 3 * DAY) });
    const past2 = await makeLegalVersion("terms", { effectiveAt: new Date(NOW.getTime() - DAY) });
    await makeLegalVersion("terms", { effectiveAt: new Date(NOW.getTime() - DAY), cancelledAt: NOW });
    const next = await upcoming();
    const byNumber = Object.fromEntries((await listVersionDtos("terms", NOW)).map((v) => [v.number, v.status]));
    expect(byNumber).toEqual({ [past1.number]: "PAST", [past2.number]: "CURRENT", 3: "CANCELLED", [next.number]: "UPCOMING" });
    expect((await getCurrentVersion("terms", NOW))?.id).toBe(past2.id);
    expect((await getUpcomingVersion("terms", NOW))?.id).toBe(next.id);
  });

  it("getVersionDto : inconnue et clé inconnue", async () => {
    await rejects(getVersionDto("terms", 4, NOW), "NOT_FOUND");
    await rejects(getVersionDto("nope", 1, NOW), "NOT_FOUND");
    await rejects(listVersionDtos("nope", NOW), "NOT_FOUND");
  });

  it("listDocumentOverview : cinq documents dans l'ordre du registre", async () => {
    const staff = await makeStaff("SUPER_ADMIN");
    await makeLegalVersion("terms", { body: "A", effectiveAt: new Date(NOW.getTime() - DAY), publishedById: staff.id });
    const next = await upcoming();
    await makeLegalDraft("terms", { body: "Autre" });
    const overview = await listDocumentOverview(NOW);
    expect(overview.map((o) => o.key)).toEqual(["legal-notice", "privacy", "cookies", "terms", "service-terms"]);
    const terms = overview.find((o) => o.key === "terms")!;
    expect(terms.current).toMatchObject({ number: 1, publishedBy: { id: staff.id } });
    expect(terms.upcoming?.number).toBe(next.number);
    expect(terms).toMatchObject({ hasUnpublishedChanges: true, requiresAcceptance: true, acceptedBy: "user", path: "/cgu" });
    expect(terms.draftUpdatedAt).not.toBeNull();
    expect(overview[0]).toMatchObject({ current: null, upcoming: null, draftUpdatedAt: null });
  });

  it("countAcceptancesByVersion", async () => {
    await rejects(countAcceptancesByVersion("nope"), "NOT_FOUND");
    expect(await countAcceptancesByVersion("privacy")).toEqual([]);
    expect(await countAcceptancesByVersion("terms")).toEqual([]);
    const v1 = await makeLegalVersion("terms");
    const v2 = await makeLegalVersion("terms");
    await makeLegalAcceptance({ userId: (await makeUser()).id, versionId: v2.id });
    await makeLegalAcceptance({ userId: (await makeUser()).id, versionId: v2.id });
    expect(await countAcceptancesByVersion("terms")).toEqual([
      { versionId: v2.id, number: 2, count: 2 },
      { versionId: v1.id, number: 1, count: 0 },
    ]);
  });
});
