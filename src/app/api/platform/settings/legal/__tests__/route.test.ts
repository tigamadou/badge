import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { LEGAL_VARIABLES } from "@/lib/legal/variables";
import { fillLegalSettings, makeLegalVersion, makeStaff } from "@/test/factories";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { getServerSession } from "next-auth";
import { GET, PATCH } from "@/app/api/platform/settings/legal/route";

const url = "http://localhost/api/platform/settings/legal";
const patch = (body: unknown) =>
  PATCH(
    new NextRequest(url, {
      method: "PATCH",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "content-type": "application/json" },
    }),
    { params: Promise.resolve({}) },
  );
const get = () => GET(new NextRequest(url), { params: Promise.resolve({}) });

async function as(role: Parameters<typeof makeStaff>[0]) {
  const u = await makeStaff(role);
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id, isStaff: true } } as never);
  return u;
}

describe("/api/platform/settings/legal", () => {
  beforeEach(async () => {
    vi.mocked(getServerSession).mockReset();
    const empty = Object.fromEntries(LEGAL_VARIABLES.map((v) => [v.field, ""]));
    await prisma.platformSettings.upsert({ where: { id: "singleton" }, create: { id: "singleton", ...empty }, update: empty });
  });

  it("401 sans session", async () => {
    expect((await patch({ "contact.email": "a@b.fr" })).status).toBe(401);
    expect((await get()).status).toBe(401);
  });

  it("PATCH 403 sans settings.legal.update, GET permis avec settings.read", async () => {
    await as("STAFF_ADMIN");
    expect((await patch({ "contact.email": "a@b.fr" })).status).toBe(403);
    const res = await get();
    expect(res.status).toBe(200);
    expect((await res.json()).values["contact.email"]).toBe("");
  });

  it("400 : corps non JSON, e-mail invalide, clé inconnue", async () => {
    await as("SUPER_ADMIN");
    for (const body of ["pas du json", { "contact.email": "nope" }, { inconnue: "x" }, {}]) {
      const res = await patch(body);
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe("INVALID_BODY");
    }
  });

  it("200 : écrit, renvoie values et changed, audite", async () => {
    const u = await as("SUPER_ADMIN");
    const res = await patch({ "contact.email": "contact@exemple.test" });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.changed).toEqual(["contact.email"]);
    expect(json.values["contact.email"]).toBe("contact@exemple.test");
    expect(await prisma.activityLog.count({ where: { type: "PLATFORM_LEGAL_SETTINGS_UPDATED", userId: u.id } })).toBe(1);
  });

  it("200 sans changement : changed vide, aucun journal", async () => {
    await as("SUPER_ADMIN");
    await fillLegalSettings({ contactEmail: "contact@exemple.test" });
    const json = await (await patch({ "contact.email": "contact@exemple.test" })).json();
    expect(json.changed).toEqual([]);
    expect(await prisma.activityLog.count({ where: { type: "PLATFORM_LEGAL_SETTINGS_UPDATED" } })).toBe(0);
  });

  it("409 : champ vidé utilisé par une version, colonne inchangée", async () => {
    await as("SUPER_ADMIN");
    await fillLegalSettings({ editeurDenomination: "Acme" });
    await makeLegalVersion("legal-notice", { body: "{{editeur.denomination}}" });
    const res = await patch({ "editeur.denomination": "" });
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.error).toBe("LEGAL_FIELD_IN_USE");
    expect(json.message).toContain("Mentions légales (en vigueur)");
    expect(json.conflicts[0].key).toBe("editeur.denomination");
    const row = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect(row.editeurDenomination).toBe("Acme");
  });

  it("409 : message pour une version à venir", async () => {
    await as("SUPER_ADMIN");
    await fillLegalSettings({ editeurDenomination: "Acme" });
    await makeLegalVersion("cookies", { body: "{{editeur.denomination}}", effectiveAt: new Date(Date.now() + 5 * 86_400_000) });
    const json = await (await patch({ "editeur.denomination": "" })).json();
    expect(json.message).toContain("Cookies (à venir)");
  });
});
