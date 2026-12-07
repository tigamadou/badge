import { describe, it, expect, vi } from "vitest";
import { ActionError } from "@/lib/toast";
import { cancelVersion, fetchPreview, fetchVersion, legalErrorMessage, publishVersion, saveDraft } from "../legal-actions";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const fake = (res: Response) => vi.fn(async () => res) as unknown as typeof fetch;

describe("saveDraft", () => {
  it("PUT du corps ; lève la Response si échec", async () => {
    const ok = fake(json(200, { draft: {} }));
    await saveDraft("terms", "texte", ok);
    expect(ok).toHaveBeenCalledWith("/api/platform/legal/documents/terms/draft", expect.objectContaining({ method: "PUT", body: JSON.stringify({ body: "texte" }) }));
    await expect(saveDraft("terms", "x", fake(json(403, {})))).rejects.toBeInstanceOf(Response);
  });
});

describe("publishVersion", () => {
  it("201 : version et e-mails", async () => {
    const f = fake(json(201, { version: { number: 2 }, emailsEnqueued: 3 }));
    const r = await publishVersion("terms", { change: "MINOR" }, f);
    expect(r).toEqual({ ok: true, version: { number: 2 }, emailsEnqueued: 3 });
    expect(f).toHaveBeenCalledWith("/api/platform/legal/documents/terms/publish", expect.objectContaining({ method: "POST", body: JSON.stringify({ change: "MINOR" }) }));
  });
  it("422 VARIABLES : listes conservées", async () => {
    const r = await publishVersion("terms", { change: "MINOR" }, fake(json(422, { error: "VARIABLES", code: "VARIABLES", unknown: ["a.b"], empty: ["editeur.rccm"] })));
    expect(r).toMatchObject({ ok: false, status: 422, code: "VARIABLES", unknown: ["a.b"], empty: ["editeur.rccm"] });
    expect((r as { message: string }).message).toContain("variables");
  });
  it("422 EMPTY_BODY sans code : le code vient de error", async () => {
    const r = await publishVersion("terms", { change: "MINOR" }, fake(json(422, { error: "EMPTY_BODY" })));
    expect(r).toMatchObject({ ok: false, code: "EMPTY_BODY", unknown: [], empty: [] });
  });
  it("409 UPCOMING_EXISTS : numéro et date dans le message", async () => {
    const r = await publishVersion("terms", { change: "MAJOR" }, fake(json(409, { error: "UPCOMING_EXISTS", code: "UPCOMING_EXISTS", number: 3, effectiveAt: "2027-01-05T23:00:00.000Z" })));
    expect(r).toMatchObject({ ok: false, status: 409, code: "UPCOMING_EXISTS" });
    expect((r as { message: string }).message).toContain("version 3");
    expect((r as { message: string }).message).toContain("06/01/2027");
  });
  it("500 non JSON : échec générique sans exception", async () => {
    const r = await publishVersion("terms", { change: "MINOR" }, fake(new Response("<html>", { status: 500 })));
    expect(r).toMatchObject({ ok: false, status: 500, code: "UNKNOWN", message: "Une erreur est survenue. Réessayez." });
  });
});

describe("legalErrorMessage", () => {
  it("couvre chaque code", () => {
    expect(legalErrorMessage(422, { code: "EFFECTIVE_DATE" })).toContain("date");
    expect(legalErrorMessage(409, { error: "CONCURRENT" })).toContain("en cours");
    expect(legalErrorMessage(404, { code: "NOT_FOUND" })).toContain("introuvable");
    expect(legalErrorMessage(409, { code: "UPCOMING_EXISTS" })).toBe("Une version à venir existe déjà : annulez-la avant d'en publier une nouvelle.");
    expect(legalErrorMessage(409, { code: "CANCEL_NOT_ALLOWED", reason: "HAS_ACCEPTANCES" })).toContain("acceptée");
    expect(legalErrorMessage(409, { code: "CANCEL_NOT_ALLOWED", reason: "IN_FORCE" })).toContain("en vigueur");
    expect(legalErrorMessage(409, { code: "CANCEL_NOT_ALLOWED", reason: "ALREADY_CANCELLED" })).toContain("déjà annulée");
    expect(legalErrorMessage(409, { code: "CANCEL_NOT_ALLOWED" })).toContain("ne peut pas être annulée");
    expect(legalErrorMessage(403, {})).toContain("droit");
  });
});

describe("cancelVersion", () => {
  it("POST puis succès", async () => {
    const f = fake(json(200, { version: {} }));
    await cancelVersion("terms", 4, f);
    expect(f).toHaveBeenCalledWith("/api/platform/legal/documents/terms/versions/4/cancel", { method: "POST" });
  });
  it("409 : ActionError en français", async () => {
    const err = await cancelVersion("terms", 4, fake(json(409, { code: "CANCEL_NOT_ALLOWED", reason: "HAS_ACCEPTANCES" }))).catch((e) => e);
    expect(err).toBeInstanceOf(ActionError);
    expect(err.message).toContain("acceptée");
  });
  it("réponse non JSON : message générique", async () => {
    const err = await cancelVersion("terms", 4, fake(new Response("x", { status: 500 }))).catch((e) => e);
    expect(err).toBeInstanceOf(ActionError);
  });
});

describe("fetchVersion et fetchPreview", () => {
  it("lisent la version et l'aperçu, lèvent la Response sinon", async () => {
    expect(await fetchVersion("terms", 1, fake(json(200, { version: { number: 1, body: "x" } })))).toEqual({ number: 1, body: "x" });
    await expect(fetchVersion("terms", 9, fake(json(404, {})))).rejects.toBeInstanceOf(Response);
    const f = fake(json(200, { html: "<p>x</p>", unknown: [], empty: [] }));
    expect(await fetchPreview("terms", "x", f)).toEqual({ html: "<p>x</p>", unknown: [], empty: [] });
    await expect(fetchPreview("terms", "x", fake(json(422, {})))).rejects.toBeInstanceOf(Response);
  });
});
