import { test, expect } from "@playwright/test";
import { cleanupE2ETestData, createTestUser, disconnectDb, getDb } from "../helpers/db";
import { mailpit } from "../helpers/mailpit";
import { expectNoHorizontalOverflow } from "../helpers/pagination";

test.describe.configure({ mode: "serial", retries: 0, timeout: 120_000 });

const COLUMNS = [
  "editeurDenomination", "contactEmail", "contactSupportEmail", "contactTelephone", "contactAdresse",
  "contactHoraires", "donneesContactEmail",
] as const;
const select = Object.fromEntries(COLUMNS.map((c) => [c, true]));
const LEGAL_LINKS = ["/mentions-legales", "/confidentialite", "/cookies", "/cgu", "/conditions-de-service"];

async function setContact(data: Partial<Record<(typeof COLUMNS)[number], string>>) {
  await getDb().platformSettings.upsert({ where: { id: "singleton" }, update: data, create: { id: "singleton", ...data } });
}

test.describe("Public — Contact et pied de page", () => {
  let snapshot: Record<string, string> | null = null;

  test.beforeAll(async () => {
    snapshot = (await getDb().platformSettings.findUnique({ where: { id: "singleton" }, select })) as Record<string, string> | null;
  });

  test.afterAll(async () => {
    const data = snapshot ?? Object.fromEntries(COLUMNS.map((c) => [c, ""]));
    await getDb().platformSettings.upsert({ where: { id: "singleton" }, update: data, create: { id: "singleton", ...data } });
    await cleanupE2ETestData();
    await disconnectDb();
  });

  test("valeurs fournies : coordonnées et cinq liens légaux", async ({ page }) => {
    await setContact({
      editeurDenomination: "E2E Société fictive",
      contactEmail: "contact@e2e-fictif.test",
      contactSupportEmail: "support@e2e-fictif.test",
      contactTelephone: "+229 00 00 00 00",
      contactAdresse: "1 rue Fictive, Cotonou",
      contactHoraires: "Lundi au vendredi",
      donneesContactEmail: "donnees@e2e-fictif.test",
    });
    await page.goto("/contact");
    for (const t of ["contact@e2e-fictif.test", "support@e2e-fictif.test", "+229 00 00 00 00", "1 rue Fictive, Cotonou", "donnees@e2e-fictif.test"]) {
      await expect(page.getByText(t).first()).toBeVisible();
    }
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByText("contact@e2e-fictif.test")).toBeVisible();
    await expect(footer.getByText("© ").first()).toContainText("E2E Société fictive");
    for (const href of LEGAL_LINKS) await expect(footer.locator(`a[href="${href}"]`).first()).toBeVisible();
  });

  test("champs vides : lignes absentes, pas d'erreur", async ({ page }) => {
    await setContact({
      editeurDenomination: "", contactEmail: "", contactSupportEmail: "", contactTelephone: "",
      contactAdresse: "", contactHoraires: "", donneesContactEmail: "",
    });
    const res = await page.goto("/contact");
    expect(res?.status()).toBe(200);
    await expect(page.getByText("Utilisez le formulaire pour nous écrire")).toBeVisible();
    await expect(page.getByRole("contentinfo").locator('a[href^="mailto:"]')).toHaveCount(0);
    for (const href of LEGAL_LINKS) await expect(page.getByRole("contentinfo").locator(`a[href="${href}"]`).first()).toBeVisible();
  });

  test("le pied d'un e-mail de la plateforme porte l'adresse de contact", async ({ request }) => {
    await setContact({ contactEmail: "contact@e2e-fictif.test" });
    const user = await createTestUser({ scope: "contact-mail", verified: true });
    await mailpit.clear();
    const res = await request.post("/api/auth/forgot-password", { data: { email: user.email } });
    expect(res.status()).toBeLessThan(500);
    const msg = await mailpit.expectMail({ to: user.email, bodyPattern: /contact@e2e-fictif\.test/, timeoutMs: 10_000 });
    expect(msg).toBeTruthy();
  });

  for (const width of [360, 1024, 1280]) {
    test(`pas de débordement horizontal à ${width} px`, async ({ page }) => {
      await setContact({ contactEmail: "contact@e2e-fictif.test", contactAdresse: "1 rue Fictive, Cotonou" });
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/contact");
      await expectNoHorizontalOverflow(page);
    });
  }
});
