import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { Permission } from "@/lib/permissions";
import { fillLegalSettings, makeLegalAcceptance, makeLegalDraft, makeLegalVersion, makeUser, seedFactories } from "@/test/factories";

const mocks = vi.hoisted(() => ({ permissions: new Set<string>() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
// Seule la session se mocke : la garde rend les permissions effectives choisies par le test.
vi.mock("@/app/platform/page-guard", () => ({
  requirePlatformPage: vi.fn(async () => ({ userId: "u", permissions: mocks.permissions })),
}));

import PlatformPageDetail from "../page";
import { resolveTab } from "../tabs";

seedFactories(4704);

const ALL: Permission[] = ["site_pages.read", "site_pages.update", "legal.publish", "legal.acceptances.read"] as Permission[];
const render = async (key: string, onglet?: string) =>
  renderToStaticMarkup(await PlatformPageDetail({ params: Promise.resolve({ key }), searchParams: Promise.resolve({ onglet }) }));

beforeEach(() => {
  mocks.permissions = new Set(ALL);
});

describe("resolveTab", () => {
  it("contenu seulement pour un document légal", () => {
    expect(resolveTab(true, "contenu")).toBe("contenu");
    expect(resolveTab(true, undefined)).toBe("referencement");
    expect(resolveTab(true, "autre")).toBe("referencement");
    expect(resolveTab(true, ["contenu"])).toBe("referencement");
    expect(resolveTab(false, "contenu")).toBe("referencement");
  });
});

describe("page de détail", () => {
  it("clé inconnue : notFound", async () => {
    await expect(render("inconnue")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("clé non légale : pas d'onglets, formulaire de référencement", async () => {
    const html = await render("about", "contenu");
    expect(html).not.toContain("Sections de la page");
    expect(html).toContain("site-page-title");
  });

  it("clé légale : onglet Référencement par défaut", async () => {
    const html = await render("terms");
    expect(html).toContain("Sections de la page");
    expect(html).toContain("?onglet=contenu");
    expect(html).toContain("site-page-title");
    expect(html).not.toContain("legal-body");
  });

  it("?onglet=contenu : éditeur, publication et acceptations selon les permissions", async () => {
    await fillLegalSettings();
    const v1 = await makeLegalVersion("terms", { body: "Texte v1" });
    await makeLegalDraft("terms", { body: "Mon brouillon" });
    await makeLegalAcceptance({ userId: (await makeUser()).id, versionId: v1.id });
    const html = await render("terms", "contenu");
    expect(html).toContain("legal-body");
    expect(html).toContain("Mon brouillon");
    expect(html).toContain("Publier une version");
    expect(html).toContain("Acceptations");
    expect(html).toContain("Version 1");
  });

  it("sans legal.publish ni legal.acceptances.read ni site_pages.update", async () => {
    mocks.permissions = new Set(["site_pages.read"]);
    await makeLegalVersion("terms", { body: "Texte v1" });
    const html = await render("terms", "contenu");
    expect(html).toContain("lecture seule");
    expect(html).not.toContain("Publier une version");
    expect(html).not.toContain("Acceptations");
    expect(html).not.toContain("Enregistrer le brouillon");
  });
});
