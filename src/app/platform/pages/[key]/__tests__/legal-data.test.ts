import { describe, it, expect } from "vitest";
import { fillLegalSettings, makeLegalAcceptance, makeLegalDraft, makeLegalVersion, makeUser, seedFactories } from "@/test/factories";
import { loadLegalContent } from "../legal-data";

seedFactories(4703);

const DAY = 86_400_000;
const NOW = new Date("2026-12-10T10:00:00Z");

describe("loadLegalContent", () => {
  it("brouillon, valeurs, versions avec statuts et numéros courant / à venir", async () => {
    await fillLegalSettings({ editeurDenomination: "Acme" });
    await makeLegalVersion("terms", { body: "v1", effectiveAt: new Date(NOW.getTime() - 9 * DAY), publishedAt: new Date(NOW.getTime() - 9 * DAY) });
    await makeLegalVersion("terms", { body: "v2", effectiveAt: new Date(NOW.getTime() - DAY), publishedAt: new Date(NOW.getTime() - 2 * DAY) });
    await makeLegalVersion("terms", { body: "v3", effectiveAt: new Date(NOW.getTime() + 5 * DAY), publishedAt: NOW });
    await makeLegalVersion("terms", { body: "v4", effectiveAt: new Date(NOW.getTime() + 8 * DAY), publishedAt: NOW, cancelledAt: NOW });
    await makeLegalDraft("terms", { body: "Brouillon" });

    const data = await loadLegalContent("terms", { includeAcceptances: false }, NOW);
    expect(data.draft.body).toBe("Brouillon");
    expect(typeof data.draft.updatedAt).toBe("string");
    expect(data.values["editeur.denomination"]).toBe("Acme");
    expect(data.versions.map((v) => [v.number, v.status])).toEqual([
      [4, "CANCELLED"],
      [3, "UPCOMING"],
      [2, "CURRENT"],
      [1, "PAST"],
    ]);
    expect(data.currentNumber).toBe(2);
    expect(data.upcomingNumber).toBe(3);
    expect(data.versions.every((v) => v.acceptanceCount === null)).toBe(true);
  });

  it("comptes d'acceptation par version, sans compter une autre clé", async () => {
    const v1 = await makeLegalVersion("terms", { effectiveAt: new Date(NOW.getTime() - 9 * DAY), publishedAt: new Date(NOW.getTime() - 9 * DAY) });
    const v2 = await makeLegalVersion("terms", { effectiveAt: new Date(NOW.getTime() - DAY), publishedAt: new Date(NOW.getTime() - DAY) });
    const other = await makeLegalVersion("service-terms");
    const [a, b] = [await makeUser(), await makeUser()];
    await makeLegalAcceptance({ userId: a.id, versionId: v1.id });
    await makeLegalAcceptance({ userId: a.id, versionId: v2.id });
    await makeLegalAcceptance({ userId: b.id, versionId: v2.id });
    await makeLegalAcceptance({ userId: a.id, versionId: other.id });

    const data = await loadLegalContent("terms", { includeAcceptances: true }, NOW);
    expect(Object.fromEntries(data.versions.map((v) => [v.number, v.acceptanceCount]))).toEqual({ 1: 1, 2: 2 });
  });

  it("version sans acceptation : 0 ; document informatif : null", async () => {
    await makeLegalVersion("terms");
    expect((await loadLegalContent("terms", { includeAcceptances: true }, NOW)).versions[0].acceptanceCount).toBe(0);
    await makeLegalVersion("privacy");
    expect((await loadLegalContent("privacy", { includeAcceptances: true }, NOW)).versions[0].acceptanceCount).toBeNull();
  });

  it("clé sans brouillon ni version : texte vide, aucun numéro", async () => {
    const data = await loadLegalContent("cookies", { includeAcceptances: true }, NOW);
    expect(data.draft).toEqual({ body: "", updatedAt: null });
    expect(data.versions).toEqual([]);
    expect(data.currentNumber).toBeNull();
    expect(data.upcomingNumber).toBeNull();
  });

  it("clé hors registre : erreur", async () => {
    await expect(loadLegalContent("nope", { includeAcceptances: false }, NOW)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
