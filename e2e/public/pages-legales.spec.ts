import { test, expect } from "@playwright/test";
import { disconnectDb } from "../helpers/db";
import { cleanupLegalVersions, createLegalVersion, daysFromNow, setLegalValues } from "../helpers/pages-legales";

const PAGES = [
  { path: "/mentions-legales", key: "legal-notice", h1: /mentions légales/i },
  { path: "/confidentialite", key: "privacy", h1: /politique de confidentialité/i },
  { path: "/cookies", key: "cookies", h1: /cookies/i },
  { path: "/cgu", key: "terms", h1: /conditions générales d'utilisation/i },
  { path: "/conditions-de-service", key: "service-terms", h1: /conditions de service/i },
] as const;

const VERSION_LINE = /Version \d+ — en vigueur depuis le \d{2}\/\d{2}\/\d{4}/;

test.describe.configure({ mode: "serial" });

test.describe("Public — Pages légales", () => {
  const numbers: Record<string, number> = {};
  let privacyOld = 0;
  let privacyCancelled = 0;
  let privacyUpcoming = 0;

  test.beforeAll(async () => {
    await setLegalValues({ editeurDenomination: "E2E Légal SARL", editeurIfu: "" });
    for (const { key } of PAGES) {
      numbers[key] = await createLegalVersion(key, {
        body: `## Article E2E\n\nÉditeur : {{editeur.denomination}}\n\nIFU : {{editeur.ifu}}`,
        effectiveAt: daysFromNow(-20),
      });
    }
    // « privacy » porte l'historique complet : ancienne, annulée, en vigueur (hostile), à venir.
    privacyOld = numbers.privacy;
    privacyCancelled = await createLegalVersion("privacy", { body: "Version annulée E2E", effectiveAt: daysFromNow(-10), cancelled: true });
    numbers.privacy = await createLegalVersion("privacy", {
      body: "Corps E2E {{editeur.denomination}}\n\n<script>window.__pwned = true</script>\n\n[piège](javascript:alert(1))",
      effectiveAt: daysFromNow(-5),
    });
    privacyUpcoming = await createLegalVersion("privacy", { body: "Version à venir E2E", effectiveAt: daysFromNow(10) });
  });

  test.afterAll(async () => {
    await cleanupLegalVersions();
    await disconnectDb();
  });

  // --- Accès & rendu ---
  for (const { path, key, h1 } of PAGES) {
    test(`${path} : version en vigueur, variables résolues, header et footer publics`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBeLessThan(400);
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { level: 1, name: h1 })).toBeVisible();
      await expect(page.getByText(`Version ${numbers[key]} — en vigueur depuis le`)).toBeVisible();
      await expect(page.getByText(VERSION_LINE).first()).toBeVisible();
      await expect(page.locator(".legal-prose")).toContainText("E2E Légal SARL");
      await expect(page.locator(".legal-prose")).not.toContainText("{{");
      await expect(page.getByRole("link", { name: /se connecter/i }).first()).toBeVisible();
      await expect(page.locator("footer").first()).toBeVisible();
    });
  }

  test("variable vide : [non renseigné]", async ({ page }) => {
    await page.goto("/mentions-legales");
    await expect(page.locator(".legal-prose")).toContainText("IFU : [non renseigné]");
  });

  // --- Actions UI ---
  test("l'historique mène à une ancienne version", async ({ page }) => {
    await page.goto("/confidentialite");
    await expect(page.getByRole("heading", { name: "Historique des versions" })).toBeVisible();
    await page.locator("table a", { hasText: new RegExp(`^${privacyOld}$`) }).click();
    await expect(page).toHaveURL(new RegExp(`/confidentialite\\?version=${privacyOld}$`));
    await expect(page.getByText("n'est plus en vigueur")).toBeVisible();
    await expect(page.locator(".legal-prose")).toContainText("Éditeur : E2E Légal SARL");
  });

  test("l'encart de version à venir mène à cette version", async ({ page }) => {
    await page.goto("/confidentialite");
    await expect(page.getByText("Une nouvelle version entre en vigueur le")).toBeVisible();
    await page.getByRole("link", { name: `Consulter la version ${privacyUpcoming}` }).click();
    await expect(page).toHaveURL(new RegExp(`/confidentialite\\?version=${privacyUpcoming}$`));
    await expect(page.getByText(`Version ${privacyUpcoming} — entre en vigueur le`)).toBeVisible();
    await expect(page.locator(".legal-prose")).toContainText("Version à venir E2E");
  });

  // --- États ---
  test("version annulée marquée", async ({ page }) => {
    await page.goto(`/confidentialite?version=${privacyCancelled}`);
    await expect(page.getByText(`Version ${privacyCancelled} — annulée`)).toBeVisible();
    await expect(page.getByText("jamais entrée en vigueur")).toBeVisible();
  });

  test("sans version à venir : pas d'encart", async ({ page }) => {
    await page.goto("/cookies");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Une nouvelle version entre en vigueur")).toHaveCount(0);
  });

  for (const bad of ["abc", "9999"]) {
    test(`?version=${bad} : page introuvable`, async ({ page }) => {
      await page.goto(`/cgu?version=${bad}`);
      await expect(page.getByRole("heading", { level: 1, name: "Page introuvable" })).toBeVisible();
      await expect(page.getByText(VERSION_LINE)).toHaveCount(0);
    });
  }

  test("Markdown hostile neutralisé", async ({ page }) => {
    await page.goto("/confidentialite");
    await expect(page.locator(".legal-prose")).toContainText("Corps E2E E2E Légal SARL");
    await expect(page.locator(".legal-prose script")).toHaveCount(0);
    await expect(page.locator('a[href^="javascript:" i]')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __pwned?: boolean }).__pwned)).toBeUndefined();
  });

  // --- Contrôle visuel ---
  for (const width of [360, 1024, 1280]) {
    test(`contrôle visuel à ${width} px : pas de défilement horizontal`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      for (const { path } of PAGES) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${path} à ${width}px`).toBeLessThanOrEqual(0);
        await page.screenshot({ path: testInfo.outputPath(`${path.slice(1)}-${width}.png`), fullPage: true });
      }
    });
  }
});
