import { describe, it, expect, vi, afterEach } from "vitest";
import { seedFactories } from "@/test/factories";
import { makeSitePage } from "@/test/factories-pages-seo";
import { getRegistryPage } from "../registry";
import { buildSitePageMetadata } from "../metadata";

vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));

seedFactories(8301);

afterEach(() => vi.unstubAllEnvs());

describe("buildSitePageMetadata", () => {
  it("valeurs par défaut en production", async () => {
    vi.stubEnv("BADGE_ENV", "prod");
    const def = getRegistryPage("about");
    const meta = await buildSitePageMetadata("about");
    expect(meta.title).toEqual({ absolute: def.defaultTitle });
    expect(meta.description).toBe(def.defaultDescription);
    expect(meta.alternates).toEqual({ canonical: "/a-propos" });
    expect(meta.openGraph).toMatchObject({ type: "website", locale: "fr_FR", title: def.defaultTitle, url: "/a-propos" });
    expect(meta.openGraph).not.toHaveProperty("images");
    expect(meta.twitter).toMatchObject({ card: "summary" });
    expect(meta.twitter).not.toHaveProperty("images");
    expect(meta.robots).toEqual({ index: true, follow: true });
  });

  it("surcharge, image et noindex enregistrés", async () => {
    vi.stubEnv("BADGE_ENV", "prod");
    await makeSitePage("pricing", { title: "Nos prix", description: "Détail", ogImageKey: "site-pages/pricing/a.png", noindex: true });
    const meta = await buildSitePageMetadata("pricing");
    expect(meta.title).toEqual({ absolute: "Nos prix" });
    expect(meta.description).toBe("Détail");
    expect(meta.openGraph).toMatchObject({ images: [{ url: "/api/public/site-pages/pricing/og-image" }] });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", images: ["/api/public/site-pages/pricing/og-image"] });
    expect(meta.robots).toEqual({ index: false, follow: false });
  });

  it.each(["dev", "preprod", ""])("BADGE_ENV=%j : noindex malgré un réglage indexable", async (env) => {
    vi.stubEnv("BADGE_ENV", env);
    await makeSitePage("contact", { noindex: false });
    expect((await buildSitePageMetadata("contact")).robots).toEqual({ index: false, follow: false });
  });
});
