import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/prisma";
import { makeLegalDraft, makeLegalVersion, makeStaff, fillLegalSettings, seedFactories } from "@/test/factories";
import { getDraft, saveDraft, LegalDraftError } from "../drafts";

seedFactories(4701);

describe("getDraft", () => {
  it("lit un brouillon existant avec son auteur", async () => {
    const staff = await makeStaff("SUPER_ADMIN");
    await makeLegalDraft("terms", { body: "Texte", updatedById: staff.id });
    const draft = await getDraft("terms");
    expect(draft.body).toBe("Texte");
    expect(draft.updatedBy).toEqual({ id: staff.id, name: staff.name });
    expect(draft.updatedAt).not.toBeNull();
  });

  it("repart de la dernière version non annulée quand la ligne manque", async () => {
    await makeLegalVersion("terms", { body: "V1" });
    await makeLegalVersion("terms", { body: "V2 annulée", cancelledAt: new Date() });
    const draft = await getDraft("terms");
    expect(draft).toMatchObject({ body: "V1", updatedAt: null, updatedBy: null, hasUnpublishedChanges: false });
    expect(await prisma.legalDocumentDraft.count()).toBe(0);
  });

  it("renvoie un corps vide sans brouillon ni version", async () => {
    const draft = await getDraft("cookies");
    expect(draft.body).toBe("");
    expect(draft.hasUnpublishedChanges).toBe(false);
  });

  it("signale les modifications non publiées", async () => {
    await makeLegalVersion("privacy", { body: "A" });
    await makeLegalDraft("privacy", { body: "A" });
    expect((await getDraft("privacy")).hasUnpublishedChanges).toBe(false);
    await makeStaff("SUPER_ADMIN").then((s) => saveDraft("privacy", "B", { userId: s.id }));
    expect((await getDraft("privacy")).hasUnpublishedChanges).toBe(true);
  });

  it("refuse une clé inconnue", async () => {
    await expect(getDraft("nope")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getDraft("nope")).rejects.toBeInstanceOf(LegalDraftError);
  });

  it("signale les variables inconnues et vides", async () => {
    await fillLegalSettings({ editeurDenomination: "Acme", editeurForme: "" });
    await makeLegalDraft("terms", { body: "{{editeur.denomination}} {{editeur.forme}} {{inconnue.x}}" });
    const { check } = await getDraft("terms");
    expect(check).toEqual({ unknown: ["inconnue.x"], empty: ["editeur.forme"] });
  });
});

describe("saveDraft", () => {
  it("persiste, audite sans le corps et survit à une publication", async () => {
    const staff = await makeStaff("SUPER_ADMIN");
    const dto = await saveDraft("terms", "Secret de brouillon", { userId: staff.id });
    expect(dto.body).toBe("Secret de brouillon");
    expect(dto.updatedBy?.id).toBe(staff.id);
    const log = await prisma.activityLog.findFirstOrThrow({ where: { type: "LEGAL_DRAFT_UPDATED" } });
    expect(log.targetId).toBe("terms");
    expect(JSON.stringify(log.details)).not.toContain("Secret");
    expect(log.details).toMatchObject({ key: "terms", length: 19, changed: true });

    await makeLegalVersion("terms", { body: "Secret de brouillon" });
    expect((await getDraft("terms")).body).toBe("Secret de brouillon");
  });

  it("écrase un brouillon existant et note l'absence de changement", async () => {
    const staff = await makeStaff("SUPER_ADMIN");
    await saveDraft("terms", "a", { userId: staff.id });
    await saveDraft("terms", "a", { userId: staff.id });
    const logs = await prisma.activityLog.findMany({ where: { type: "LEGAL_DRAFT_UPDATED" }, orderBy: { createdAt: "asc" } });
    expect(logs.map((l) => (l.details as { changed: boolean }).changed)).toEqual([true, false]);
    expect(await prisma.legalDocumentDraft.count()).toBe(1);
  });

  it("refuse une clé inconnue", async () => {
    await expect(saveDraft("nope", "x", { userId: "u" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
