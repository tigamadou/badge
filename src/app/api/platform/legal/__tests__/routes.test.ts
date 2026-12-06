import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  fillLegalSettings, makeLegalAcceptance, makeLegalDraft, makeLegalVersion, makeUser, seedFactories,
} from "@/test/factories";
import * as drafts from "@/lib/legal/drafts";
import * as publishLib from "@/lib/legal/publish";
import { LegalPublishError } from "@/lib/legal/publish";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { GET as variablesGET } from "../variables/route";
import { GET as documentsGET } from "../documents/route";
import { GET as draftGET, PUT as draftPUT } from "../documents/[key]/draft/route";
import { POST as previewPOST } from "../documents/[key]/preview/route";
import { GET as versionsGET } from "../documents/[key]/versions/route";
import { GET as versionGET } from "../documents/[key]/versions/[number]/route";
import { POST as cancelPOST } from "../documents/[key]/versions/[number]/cancel/route";
import { POST as publishPOST } from "../documents/[key]/publish/route";
import { GET as acceptancesGET } from "../documents/[key]/acceptances/route";
import { ctx, req, signInAs, signedInAsNonStaff, signedOut } from "./helpers";

seedFactories(4704);

const DAY = 86_400_000;
const k = (key: string, extra: Record<string, string> = {}) => ctx({ key, ...extra });
const verified = { emailVerifiedAt: new Date() };

beforeEach(async () => {
  vi.restoreAllMocks();
  await signInAs("SUPER_ADMIN");
});

describe("authentification et permissions", () => {
  it("401 sans session, 403 non staff, 403 sans la permission", async () => {
    signedOut();
    expect((await documentsGET(req("GET"), ctx({}))).status).toBe(401);
    await signedInAsNonStaff();
    const nonStaff = await documentsGET(req("GET"), ctx({}));
    expect(nonStaff.status).toBe(403);
    expect(await nonStaff.json()).toEqual({ error: "NOT_STAFF" });
    await signInAs("STAFF_OBSERVER");
    const denied = await variablesGET(req("GET"), ctx({}));
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({ error: "PERMISSION_DENIED" });
  });

  it("une permission par route", async () => {
    await signInAs(["site_pages.read", "site_pages.update"]);
    expect((await documentsGET(req("GET"), ctx({}))).status).toBe(200);
    expect((await draftPUT(req("PUT", { body: "x" }), k("terms"))).status).toBe(200);
    expect((await publishPOST(req("POST", { change: "MINOR" }), k("terms"))).status).toBe(403);
    expect((await cancelPOST(req("POST"), k("terms", { number: "1" }))).status).toBe(403);
    expect((await acceptancesGET(req("GET"), k("terms"))).status).toBe(403);
    await signInAs(["site_pages.read"]);
    expect((await draftPUT(req("PUT", { body: "x" }), k("terms"))).status).toBe(403);
    await signInAs(["legal.acceptances.read"]);
    expect((await acceptancesGET(req("GET"), k("terms"))).status).toBe(200);
    await signInAs(["legal.publish"]);
    expect((await cancelPOST(req("POST"), k("terms", { number: "9" }))).status).toBe(404);
  });
});

describe("lecture", () => {
  it("variables : valeurs actuelles", async () => {
    await fillLegalSettings({ editeurDenomination: "Acme" });
    const { variables } = await (await variablesGET(req("GET"), ctx({}))).json();
    expect(variables).toHaveLength(17);
    expect(variables.find((v: { key: string }) => v.key === "editeur.denomination")).toEqual({
      key: "editeur.denomination", group: "editeur", field: "editeurDenomination", label: "Dénomination sociale", value: "Acme",
    });
  });

  it("documents : cinq documents", async () => {
    const { documents } = await (await documentsGET(req("GET"), ctx({}))).json();
    expect(documents).toHaveLength(5);
  });

  it("brouillon : lecture, enregistrement, 404, 422", async () => {
    await makeLegalDraft("terms", { body: "Avant" });
    expect((await (await draftGET(req("GET"), k("terms"))).json()).draft.body).toBe("Avant");
    const put = await draftPUT(req("PUT", { body: "Après" }), k("terms"));
    expect((await put.json()).draft.body).toBe("Après");
    expect(await prisma.activityLog.count({ where: { type: "LEGAL_DRAFT_UPDATED" } })).toBe(1);
    expect((await draftGET(req("GET"), k("nope"))).status).toBe(404);
    expect((await draftPUT(req("PUT", { body: "x" }), k("nope"))).status).toBe(404);
    expect((await draftPUT(req("PUT", {}), k("terms"))).status).toBe(422);
    expect((await draftPUT(req("PUT", undefined, "pas du json"), k("terms"))).status).toBe(422);
    expect((await draftPUT(req("PUT", { body: "x".repeat(200_001) }), k("terms"))).status).toBe(422);
  });

  it("aperçu : html et variables, sans rien écrire", async () => {
    await fillLegalSettings({ editeurDenomination: "Acme", editeurForme: "" });
    const res = await previewPOST(req("POST", { body: "# Titre\n\n{{editeur.denomination}} {{editeur.forme}} {{x.y}}" }), k("terms"));
    const json = await res.json();
    expect(json.html).toContain("<h1");
    expect(json.html).toContain("Acme");
    expect(json).toMatchObject({ unknown: ["x.y"], empty: ["editeur.forme"] });
    expect(await prisma.legalDocumentDraft.count()).toBe(0);
    expect((await previewPOST(req("POST", { body: "x" }), k("nope"))).status).toBe(404);
    expect((await previewPOST(req("POST", {}), k("terms"))).status).toBe(422);
    expect((await previewPOST(req("POST", undefined, "pas du json"), k("terms"))).status).toBe(422);
  });

  it("versions : liste, détail, 404", async () => {
    await makeLegalVersion("terms", { body: "Corps v1" });
    const list = await (await versionsGET(req("GET"), k("terms"))).json();
    expect(list.versions).toHaveLength(1);
    expect(list.versions[0].body).toBeUndefined();
    const one = await (await versionGET(req("GET"), k("terms", { number: "1" }))).json();
    expect(one.version).toMatchObject({ number: 1, body: "Corps v1" });
    expect((await versionGET(req("GET"), k("terms", { number: "2" }))).status).toBe(404);
    expect((await versionGET(req("GET"), k("terms", { number: "abc" }))).status).toBe(404);
    expect((await versionGET(req("GET"), k("terms", { number: "0" }))).status).toBe(404);
    expect((await versionGET(req("GET"), k("nope", { number: "1" }))).status).toBe(404);
    expect((await versionsGET(req("GET"), k("nope"))).status).toBe(404);
  });

  it("acceptances : comptes, [] pour un document informatif, 404", async () => {
    const v = await makeLegalVersion("terms");
    await makeLegalAcceptance({ userId: (await makeUser()).id, versionId: v.id });
    expect((await (await acceptancesGET(req("GET"), k("terms"))).json()).counts).toEqual([{ versionId: v.id, number: 1, count: 1 }]);
    expect((await (await acceptancesGET(req("GET"), k("privacy"))).json()).counts).toEqual([]);
    expect((await acceptancesGET(req("GET"), k("nope"))).status).toBe(404);
  });
});

describe("publication", () => {
  it("de bout en bout : version, job en file, audit, sans adresse dans la réponse", async () => {
    await makeLegalDraft("terms", { body: "CGU" });
    const user = await makeUser(verified);
    const res = await publishPOST(req("POST", { change: "MAJOR" }), k("terms"));
    expect(res.status).toBe(201);
    const text = await res.text();
    const json = JSON.parse(text);
    expect(json.version).toMatchObject({ number: 1, change: "MAJOR", status: "UPCOMING", notifyByEmail: true });
    expect(json.emailsEnqueued).toBe(1);
    expect(text).not.toContain(user.email);
    expect(await prisma.job.count({ where: { kind: "legal.version-published" } })).toBe(1);
    expect(await prisma.activityLog.count({ where: { type: "LEGAL_VERSION_PUBLISHED" } })).toBe(1);
  });

  it("date ISO avec décalage acceptée", async () => {
    await makeLegalDraft("terms", { body: "CGU" });
    const effectiveAt = new Date(Date.now() + 10 * DAY).toISOString();
    const res = await publishPOST(req("POST", { change: "MAJOR", effectiveAt }), k("terms"));
    expect(res.status).toBe(201);
  });

  it("422 de validation", async () => {
    const bad = async (key: string, body: unknown) => (await publishPOST(req("POST", body), k(key))).status;
    expect(await bad("terms", {})).toBe(422);
    expect(await bad("terms", { change: "INITIAL" })).toBe(422);
    expect(await bad("terms", { change: "MAJOR", extra: 1 })).toBe(422);
    expect(await bad("terms", { change: "MAJOR", effectiveAt: "demain" })).toBe(422);
    expect(await bad("terms", { change: "MINOR", effectiveAt: new Date().toISOString() })).toBe(422);
    expect(await bad("terms", { change: "MINOR", notifyByEmail: true })).toBe(422);
    expect(await bad("terms", { change: "MAJOR", notifyByEmail: false })).toBe(422);
    await makeLegalDraft("privacy", { body: "Texte" });
    expect(await bad("privacy", { change: "MAJOR", notifyByEmail: false })).toBe(201);
    expect((await publishPOST(req("POST", undefined, "{"), k("terms"))).status).toBe(422);
    expect((await publishPOST(req("POST", { change: "MINOR" }), k("nope"))).status).toBe(404);
  });

  it("codes d'erreur métier", async () => {
    const publish = async (key: string, body: unknown) => {
      const res = await publishPOST(req("POST", body), k(key));
      return { status: res.status, json: await res.json() };
    };
    expect(await publish("cookies", { change: "MINOR" })).toEqual({ status: 422, json: { error: "EMPTY_BODY" } });

    await makeLegalDraft("cookies", { body: "{{x.y}}" });
    expect(await publish("cookies", { change: "MINOR" })).toEqual({
      status: 422, json: { error: "VARIABLES", code: "VARIABLES", unknown: ["x.y"], empty: [] },
    });

    await makeLegalDraft("terms", { body: "CGU" });
    const past = new Date(Date.now() + 1000).toISOString();
    expect(await publish("terms", { change: "MAJOR", effectiveAt: past })).toEqual({
      status: 422, json: { error: "EFFECTIVE_DATE", code: "EFFECTIVE_DATE" },
    });

    const first = await publish("terms", { change: "MAJOR" });
    expect(await publish("terms", { change: "MINOR" })).toEqual({
      status: 409,
      json: { error: "UPCOMING_EXISTS", code: "UPCOMING_EXISTS", number: 1, effectiveAt: first.json.version.effectiveAt },
    });
  });

  it("annulation : ok puis refusée", async () => {
    await makeLegalDraft("terms", { body: "CGU" });
    await publishPOST(req("POST", { change: "MAJOR" }), k("terms"));
    const ok = await cancelPOST(req("POST"), k("terms", { number: "1" }));
    expect(ok.status).toBe(200);
    expect((await ok.json()).version.status).toBe("CANCELLED");
    const again = await cancelPOST(req("POST"), k("terms", { number: "1" }));
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: "CANCEL_NOT_ALLOWED", code: "CANCEL_NOT_ALLOWED", reason: "ALREADY_CANCELLED" });
    expect((await cancelPOST(req("POST"), k("terms", { number: "x" }))).status).toBe(404);
    expect((await cancelPOST(req("POST"), k("terms", { number: "7" }))).status).toBe(404);
  });
});

describe("erreurs", () => {
  it("CONCURRENT : 409 avec error seul", async () => {
    vi.spyOn(publishLib, "publishVersion").mockRejectedValueOnce(new LegalPublishError("CONCURRENT"));
    const res = await publishPOST(req("POST", { change: "MINOR" }), k("terms"));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "CONCURRENT" });
  });

  it("relance une erreur inattendue", async () => {
    vi.spyOn(publishLib, "listVersionDtos").mockRejectedValueOnce(new Error("boom"));
    await expect(versionsGET(req("GET"), k("terms"))).rejects.toThrow("boom");
    vi.spyOn(drafts, "getDraft").mockRejectedValueOnce(new Error("boom"));
    await expect(draftGET(req("GET"), k("terms"))).rejects.toThrow("boom");
  });
});
