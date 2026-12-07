import { describe, it, expect, vi, afterEach } from "vitest";
import { seedFactories } from "@/test/factories";
import { makeSitePage } from "@/test/factories-pages-seo";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";

seedFactories(8302);

afterEach(() => vi.unstubAllEnvs());

describe("sitemap", () => {
  it("vide hors production", async () => {
    vi.stubEnv("BADGE_ENV", "preprod");
    expect(await sitemap()).toEqual([]);
  });

  it("production : pages indexables, noindex exclu, lastModified si surchargée", async () => {
    vi.stubEnv("BADGE_ENV", "prod");
    vi.stubEnv("NEXTAUTH_URL", "https://badge.example.com/");
    const row = await makeSitePage("pricing");
    await makeSitePage("terms", { noindex: true });
    const entries = await sitemap();
    expect(entries.map((e) => e.url)).toEqual([
      "https://badge.example.com/",
      "https://badge.example.com/fonctionnalites",
      "https://badge.example.com/tarifs",
      "https://badge.example.com/a-propos",
      "https://badge.example.com/contact",
      "https://badge.example.com/mentions-legales",
      "https://badge.example.com/confidentialite",
      "https://badge.example.com/cookies",
      "https://badge.example.com/conditions-de-service",
    ]);
    expect(entries.find((e) => e.url.endsWith("/tarifs"))!.lastModified).toEqual(row.updatedAt);
    expect(entries[0]).not.toHaveProperty("lastModified");
  });
});

describe("robots", () => {
  it("hors production : Disallow / seul, sans sitemap", () => {
    vi.stubEnv("BADGE_ENV", "dev");
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it("production : espaces connectés fermés, image de partage ouverte, sitemap", () => {
    vi.stubEnv("BADGE_ENV", "prod");
    vi.stubEnv("NEXTAUTH_URL", "https://badge.example.com");
    expect(robots()).toEqual({
      rules: {
        userAgent: "*",
        allow: ["/api/public/site-pages/"],
        disallow: ["/platform", "/org", "/event", "/account", "/api"],
      },
      sitemap: "https://badge.example.com/sitemap.xml",
    });
  });
});
