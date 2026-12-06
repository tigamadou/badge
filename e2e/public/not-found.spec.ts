import { test, expect, type Page } from "@playwright/test";
import { cleanupE2ETestData, createTestOrgWithOwner, disconnectDb } from "../helpers/db";
import { loginAs } from "../helpers/auth";

// Page 404 aux couleurs du site public.
async function expectNotFoundPage(page: Page) {
  await expect(page.getByRole("heading", { level: 1, name: "Page introuvable" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Retour à l'accueil", exact: true })).toHaveAttribute("href", "/");
}

test.describe("Public — Page 404", () => {
  test.afterAll(async () => {
    await cleanupE2ETestData();
    await disconnectDb();
  });

  test("visiteur : page, statut 404, noindex, pas de Mon espace", async ({ page }) => {
    const res = await page.goto("/page-inconnue-e2e");
    expect(res?.status()).toBe(404);
    await expectNotFoundPage(page);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("link", { name: "Mon espace" })).toHaveCount(0);
  });

  test("Retour à l'accueil mène à /", async ({ page }) => {
    await page.goto("/page-inconnue-e2e");
    await page.getByRole("link", { name: "Retour à l'accueil", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("connecté : Mon espace visible et mène à l'espace", async ({ page }) => {
    const { orgId, owner } = await createTestOrgWithOwner({ scope: "nf-a" });
    await loginAs(page, owner);
    await page.goto("/page-inconnue-e2e");
    const link = page.getByRole("link", { name: "Mon espace" });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/org/${orgId}`));
  });

  test("notFound() d'un espace connecté affiche la même page", async ({ page }) => {
    const { owner } = await createTestOrgWithOwner({ scope: "nf-b" });
    await loginAs(page, owner);
    const res = await page.goto("/org/org-inexistant-e2e");
    expect(res?.status()).toBe(404);
    await expectNotFoundPage(page);
  });

  test("/verify/<id inexistant> affiche la même page", async ({ page }) => {
    const res = await page.goto("/verify/id-inexistant-e2e");
    expect(res?.status()).toBe(404);
    await expectNotFoundPage(page);
  });

  for (const width of [360, 1024, 1280]) {
    test(`pas de débordement à ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/page-inconnue-e2e");
      await expectNotFoundPage(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow).toBe(false);
    });
  }
});
