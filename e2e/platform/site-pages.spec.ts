import { test, expect, type Page } from "@playwright/test";
import { cleanupE2ETestData, createTestStaff, disconnectDb } from "../helpers/db";
import { expectLastActivity } from "../helpers/audit";
import { loginAndEnter } from "../helpers/nav";
import { readSitePage, resetSitePages } from "../helpers/site-pages";

// Un JPEG minimal valide (1x1).
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==",
  "base64",
);

// Pas de défilement horizontal de la page.
async function expectNoHorizontalScroll(page: Page) {
  const ok = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(ok).toBe(true);
}

// Le contrôle est visible, actif (sauf `enabled = false`) et tient dans la largeur de la fenêtre.
async function expectUsable(page: Page, locator: ReturnType<Page["locator"]>, width: number, enabled = true) {
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeVisible();
  if (enabled) await expect(locator).toBeEnabled();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
}

// Le formulaire est un composant client : tant qu'il n'est pas hydraté, une saisie, un téléversement ou un
// clic sont perdus (React réinitialise le champ, le gestionnaire n'existe pas encore). React pose `__reactProps$`
// sur l'élément à l'hydratation : on attend ce signal avant toute interaction.
async function waitFormHydrated(page: Page) {
  await page.waitForFunction(() => {
    const el = document.getElementById("site-page-title");
    return !!el && Object.keys(el).some((k) => k.startsWith("__reactProps$"));
  });
}

const DEFAULT_TITLE = "Badge — À propos";

test.describe("Platform — Pages publiques (SEO)", () => {
  test.beforeAll(resetSitePages);
  test.afterAll(async () => {
    await resetSitePages();
    await cleanupE2ETestData();
    await disconnectDb();
  });

  test("le super-admin règle une page, téléverse une image, puis rétablit", async ({ page, request }) => {
    const staff = await createTestStaff({ role: "SUPER_ADMIN", scope: "site-pages" });
    await loginAndEnter(page, staff, { kind: "platform" });

    // (a) menu et liste des huit pages
    await page.locator("#app-shell-nav").getByRole("link", { name: "Pages" }).click();
    await expect(page).toHaveURL(/\/platform\/pages$/);
    await expect(page.getByRole("heading", { name: "Pages publiques" })).toBeVisible();
    await expect(page.getByRole("row")).toHaveCount(11);

    // (b) titre et description
    await page.getByRole("link", { name: "Modifier À propos" }).first().click();
    await expect(page).toHaveURL(/\/platform\/pages\/about$/);
    await waitFormHydrated(page);
    await page.getByLabel("Titre", { exact: true }).fill("Qui sommes-nous e2e");
    await page.getByLabel("Description", { exact: true }).fill("Description e2e de la page.");
    await expect(page.getByLabel("Aperçu dans les résultats de recherche")).toContainText("Qui sommes-nous e2e");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Page enregistrée.")).toBeVisible();

    await page.goto("/a-propos");
    await expect(page).toHaveTitle("Qui sommes-nous e2e");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", "Description e2e de la page.");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Qui sommes-nous e2e");
    // (f) l'environnement e2e est dev : fermé aux moteurs quels que soient les réglages
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    // (g) audit
    await expectLastActivity({ type: "SITE_PAGE_UPDATED", userId: staff.id, targetId: "about" });

    // (c) image de partage
    await page.goto("/platform/pages/about");
    await waitFormHydrated(page);
    await page.getByLabel("Choisir une image de partage").setInputFiles({ name: "partage.jpg", mimeType: "image/jpeg", buffer: JPEG });
    await expect(page.getByText("Image de partage enregistrée.")).toBeVisible();
    await page.goto("/a-propos");
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/api\/public\/site-pages\/about\/og-image$/);
    const image = await request.get("/api/public/site-pages/about/og-image");
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toBe("image/jpeg");

    // (d) case « Ne pas indexer »
    await page.goto("/platform/pages/about");
    await waitFormHydrated(page);
    await page.getByRole("switch", { name: "Ne pas indexer cette page" }).click();
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Page enregistrée.")).toBeVisible();
    expect((await readSitePage("about"))?.noindex).toBe(true);

    // (e) rétablissement
    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "Rétablir les valeurs par défaut" }).click();
    await expect(page.getByText("Valeurs par défaut rétablies.")).toBeVisible();
    expect(await readSitePage("about")).toBeNull();
    expect((await request.get("/api/public/site-pages/about/og-image")).status()).toBe(404);
    await page.goto("/a-propos");
    await expect(page).toHaveTitle(DEFAULT_TITLE);
  });

  test("robots.txt et sitemap.xml : fermés hors production, noindex sur l'accueil", async ({ page, request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    const text = await robots.text();
    expect(text).toContain("Disallow: /");
    expect(text).not.toContain("Sitemap:");
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).not.toContain("<loc>");

    await page.goto("/");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("un STAFF_ADMIN sans la permission n'a pas l'entrée et est renvoyé vers /platform", async ({ page }) => {
    const staff = await createTestStaff({ role: "STAFF_ADMIN", scope: "site-pages-denied" });
    await loginAndEnter(page, staff, { kind: "platform" });
    await expect(page.locator("#app-shell-nav").getByRole("link", { name: "Pages", exact: true })).toHaveCount(0);
    await page.goto("/platform/pages");
    await expect(page).toHaveURL(/\/platform$/);
  });

  test("pages publiques : pas de débordement à 360, 1024 et 1280 px, contrôles utilisables", async ({ page }, testInfo) => {
    const staff = await createTestStaff({ role: "SUPER_ADMIN", scope: "site-pages-viewports" });
    await loginAndEnter(page, staff, { kind: "platform" });

    for (const width of [360, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });

      await page.goto("/platform/pages");
      await expect(page.getByRole("heading", { name: "Pages publiques" })).toBeVisible();
      // Tableau dès 1280 px (xl), cartes en dessous : huit pages dans les deux cas.
      if (width >= 1280) await expect(page.getByRole("row")).toHaveCount(11);
      await expect(page.getByRole("link", { name: /^Modifier/ })).toHaveCount(10);
      await expectNoHorizontalScroll(page);
      await expectUsable(page, page.getByRole("link", { name: "Modifier À propos" }).first(), width);
      await testInfo.attach(`liste-${width}`, { body: await page.screenshot(), contentType: "image/png" });

      await page.getByRole("link", { name: "Modifier À propos" }).first().click();
      await expect(page).toHaveURL(/\/platform\/pages\/about$/);
      await expectNoHorizontalScroll(page);
      await expectUsable(page, page.getByLabel("Titre", { exact: true }), width);
      await expectUsable(page, page.getByLabel("Description", { exact: true }), width);
      await expectUsable(page, page.getByRole("switch", { name: "Ne pas indexer cette page" }), width);
      await expectUsable(page, page.getByRole("button", { name: "Enregistrer" }), width, false); // inactif tant que rien n'est modifié
      await expectUsable(page, page.getByRole("button", { name: "Rétablir les valeurs par défaut" }), width);
      await expectNoHorizontalScroll(page);
      await testInfo.attach(`about-${width}`, { body: await page.screenshot(), contentType: "image/png" });
    }
  });
});
