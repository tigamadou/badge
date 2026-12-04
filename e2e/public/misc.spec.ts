import { test, expect } from "@playwright/test";

// Pages diverses — /styleguide
// Le rendu de /register/success vit desormais dans register.spec.ts (page dediee).
test.describe("Public — Divers", () => {
  // La CI sert un build de production (404 attendu) ; en local l'app tourne en developpement.
  const enProduction = Boolean(process.env.CI);

  test("/styleguide : 404 en production, page en développement", async ({ page }) => {
    const res = await page.goto("/styleguide");
    if (enProduction) {
      expect(res?.status()).toBe(404);
      await expect(page.getByRole("heading", { name: /styleguide/i })).toHaveCount(0);
    } else {
      expect(res?.status()).toBeLessThan(400);
      await expect(page.getByRole("heading", { name: /styleguide/i })).toBeVisible();
    }
  });
});
