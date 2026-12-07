import { describe, it, expect, vi, afterEach } from "vitest";
import { seedFactories } from "@/test/factories";
import { makeSitePage } from "@/test/factories-pages-seo";
import { SITE_PAGES } from "../registry";

vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));

seedFactories(8701);

afterEach(() => vi.unstubAllEnvs());

// Chaque page publique doit être branchée sur sa propre clé du registre.
const MODULES: Record<string, () => Promise<Record<string, unknown>>> = {
  "/": () => import("@/app/(marketing)/page"),
  "/fonctionnalites": () => import("@/app/(marketing)/fonctionnalites/page"),
  "/tarifs": () => import("@/app/(marketing)/tarifs/page"),
  "/a-propos": () => import("@/app/(marketing)/a-propos/page"),
  "/contact": () => import("@/app/(marketing)/contact/page"),
  "/mentions-legales": () => import("@/app/(marketing)/mentions-legales/page"),
  "/confidentialite": () => import("@/app/(marketing)/confidentialite/page"),
  "/cookies": () => import("@/app/(marketing)/cookies/page"),
  "/cgu": () => import("@/app/(marketing)/cgu/page"),
  "/conditions-de-service": () => import("@/app/(marketing)/conditions-de-service/page"),
};

describe("câblage des pages publiques", () => {
  it("couvre les dix pages du registre", () => {
    expect(Object.keys(MODULES).sort()).toEqual(SITE_PAGES.map((p) => p.path).sort());
  });

  it.each(SITE_PAGES.map((p) => [p.key, p] as const))("%s : generateMetadata et pas metadata", async (_key, page) => {
    const mod = await MODULES[page.path]();
    expect(mod.generateMetadata).toBeTypeOf("function");
    expect(mod).not.toHaveProperty("metadata");
    const meta = await (mod.generateMetadata as () => Promise<{ title: { absolute: string }; description: string }>)();
    expect(meta.title).toEqual({ absolute: page.defaultTitle });
    expect(meta.description).toBe(page.defaultDescription);
  });

  it.each(SITE_PAGES.map((p) => [p.key, p] as const))("%s : prend la surcharge enregistrée", async (_key, page) => {
    await makeSitePage(page.key, { title: `Surcharge ${page.key}` });
    const mod = await MODULES[page.path]();
    const meta = await (mod.generateMetadata as () => Promise<{ title: { absolute: string } }>)();
    expect(meta.title).toEqual({ absolute: `Surcharge ${page.key}` });
  });
});
