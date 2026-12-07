import { describe, it, expect, vi, afterEach } from "vitest";
import { prisma } from "@/lib/prisma";
import { seedFactories } from "@/test/factories";
import { makeSitePage } from "@/test/factories-pages-seo";
import { getRegistryPage } from "../registry";
import { listSitePages, resolveSitePage } from "../resolve";

seedFactories(8201);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("resolveSitePage", () => {
  it("ligne absente : valeurs du registre", async () => {
    vi.stubEnv("BADGE_ENV", "prod");
    const page = await resolveSitePage("about");
    const def = getRegistryPage("about");
    expect(page).toMatchObject({
      key: "about",
      path: "/a-propos",
      title: def.defaultTitle,
      description: def.defaultDescription,
      ogImagePath: null,
      noindex: false,
      storedNoindex: false,
      titleIsDefault: true,
      descriptionIsDefault: true,
      updatedAt: null,
      updatedById: null,
    });
  });

  it("titre et description surchargés", async () => {
    vi.stubEnv("BADGE_ENV", "prod");
    const row = await makeSitePage("pricing", { title: "Nos prix", description: "Détail des prix" });
    const page = await resolveSitePage("pricing");
    expect(page).toMatchObject({ title: "Nos prix", description: "Détail des prix", titleIsDefault: false, descriptionIsDefault: false });
    expect(page.updatedAt).toEqual(row.updatedAt);
  });

  it.each(["", "   "])("titre et description %j : valeurs du registre", async (blank) => {
    await makeSitePage("contact", { title: blank, description: blank });
    const page = await resolveSitePage("contact");
    const def = getRegistryPage("contact");
    expect(page.title).toBe(def.defaultTitle);
    expect(page.description).toBe(def.defaultDescription);
    expect(page.titleIsDefault && page.descriptionIsDefault).toBe(true);
  });

  it("titre et description null : valeurs du registre", async () => {
    await makeSitePage("terms", { title: null, description: null });
    expect((await resolveSitePage("terms")).titleIsDefault).toBe(true);
  });

  it("noindex enregistré : respecté en production", async () => {
    vi.stubEnv("BADGE_ENV", "prod");
    await makeSitePage("privacy", { noindex: true });
    await makeSitePage("legal-notice", { noindex: false });
    expect(await resolveSitePage("privacy")).toMatchObject({ noindex: true, storedNoindex: true });
    expect(await resolveSitePage("legal-notice")).toMatchObject({ noindex: false, storedNoindex: false });
  });

  it.each(["dev", "preprod", "", "inconnu"])("BADGE_ENV=%j : noindex forcé", async (env) => {
    vi.stubEnv("BADGE_ENV", env);
    await makeSitePage("features", { noindex: false });
    expect(await resolveSitePage("features")).toMatchObject({ noindex: true, storedNoindex: false });
  });

  it("image enregistrée : URL publique stable, sinon null", async () => {
    await makeSitePage("home", { ogImageKey: "site-pages/home/x.png" });
    expect((await resolveSitePage("home")).ogImagePath).toBe("/api/public/site-pages/home/og-image");
  });

  it("lecture en panne : valeurs du registre, sans propager", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(prisma.sitePage, "findUnique").mockRejectedValue(new Error("down"));
    const page = await resolveSitePage("home");
    expect(page.title).toBe(getRegistryPage("home").defaultTitle);
  });
});

describe("listSitePages", () => {
  it("renvoie les dix pages dans l'ordre du registre, mêlant surcharges et défauts", async () => {
    await makeSitePage("pricing", { title: "Nos prix" });
    const pages = await listSitePages();
    expect(pages.map((p) => p.key)).toEqual(["home", "features", "pricing", "about", "contact", "legal-notice", "privacy", "cookies", "terms", "service-terms"]);
    expect(pages.find((p) => p.key === "pricing")!.title).toBe("Nos prix");
    expect(pages.find((p) => p.key === "about")!.titleIsDefault).toBe(true);
  });

  it("lecture en panne : dix pages par défaut", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(prisma.sitePage, "findMany").mockRejectedValue(new Error("down"));
    const pages = await listSitePages();
    expect(pages).toHaveLength(10);
    expect(pages.every((p) => p.titleIsDefault)).toBe(true);
  });
});
