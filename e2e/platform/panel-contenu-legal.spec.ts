import { createHash } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { cleanupE2ETestData, createTestOrgWithOwner, createTestStaff, createTestUser, disconnectDb, getDb } from "../helpers/db";
import { expectLastActivity } from "../helpers/audit";
import { loginAndEnter } from "../helpers/nav";
import { LEGAL_EMAIL_KIND } from "../../src/lib/jobs/email-kinds";
import { LEGAL_SETTINGS_FIELDS, type LegalSettingsField } from "../../src/lib/legal/variables";

const KEYS = ["legal-notice", "privacy", "cookies", "terms", "service-terms"];
const E2E_TEXT_SHA = createHash("sha256").update("e2e-panel-contenu-legal", "utf8").digest("hex");

// Valeurs légales de la plateforme avant la spec (restaurées à la fin), brouillons des cinq documents.
let settingsBefore: Partial<Record<LegalSettingsField, string>> = {};
let draftsBefore: { documentKey: string; body: string }[] = [];
const acceptanceIds: string[] = [];

async function setLegalSettings(overrides: Partial<Record<LegalSettingsField, string>> = {}) {
  const data = Object.fromEntries(LEGAL_SETTINGS_FIELDS.map((f) => [f, f.toLowerCase().includes("email") ? "e2e@example.test" : "Valeur e2e"])) as Record<LegalSettingsField, string>;
  const merged = { ...data, ...overrides };
  await getDb().platformSettings.upsert({ where: { id: "singleton" }, create: { id: "singleton", ...merged }, update: merged });
}

// Le composant est client : une saisie avant l'hydratation est perdue. React pose `__reactProps$` à l'hydratation.
async function waitEditorHydrated(page: Page) {
  await page.waitForFunction(() => {
    const el = document.getElementById("legal-body");
    return !!el && Object.keys(el).some((k) => k.startsWith("__reactProps$"));
  });
}

async function openContent(page: Page, key: string) {
  await page.goto(`/platform/pages/${key}?onglet=contenu`);
  await waitEditorHydrated(page);
}

const versionId = async (documentKey: string, number: number) =>
  (await getDb().legalDocumentVersion.findFirstOrThrow({ where: { documentKey, number }, select: { id: true } })).id;

async function confirmPublication(page: Page) {
  await page.getByRole("button", { name: "Publier", exact: true }).click();
  await page.getByRole("button", { name: "Confirmer la publication" }).click();
}

async function expectNoHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

async function expectUsable(page: Page, locator: ReturnType<Page["locator"]>, width: number, enabled = true) {
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeVisible();
  if (enabled) await expect(locator).toBeEnabled();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
}

test.describe.configure({ mode: "serial" });

test.describe("Platform — Onglet Contenu des pages légales", () => {
  test.beforeAll(async () => {
    const row = await getDb().platformSettings.findUnique({ where: { id: "singleton" } });
    settingsBefore = Object.fromEntries(LEGAL_SETTINGS_FIELDS.map((f) => [f, (row?.[f] as string | undefined) ?? ""]));
    draftsBefore = await getDb().legalDocumentDraft.findMany({ where: { documentKey: { in: KEYS } }, select: { documentKey: true, body: true } });
    // Une valeur vide : la publication d'un texte qui l'utilise doit être refusée.
    await setLegalSettings({ editeurRccm: "" });
  });

  test.afterAll(async () => {
    const db = getDb();
    await db.legalAcceptance.deleteMany({ where: { OR: [{ id: { in: acceptanceIds } }, { version: { documentKey: { in: KEYS }, number: { gt: 1 } } }] } });
    await db.legalRenderedText.deleteMany({ where: { sha256: E2E_TEXT_SHA } });
    await db.legalDocumentVersion.deleteMany({ where: { documentKey: { in: KEYS }, number: { gt: 1 } } });
    for (const d of draftsBefore) {
      await db.legalDocumentDraft.update({ where: { documentKey: d.documentKey }, data: { body: d.body } });
    }
    await db.platformSettings.updateMany({ where: { id: "singleton" }, data: settingsBefore });
    await db.job.deleteMany({ where: { kind: LEGAL_EMAIL_KIND.VERSION_PUBLISHED } });
    await cleanupE2ETestData();
    await disconnectDb();
  });

  test("terms : édition, aperçu, brouillon enregistré, publication refusée (variable vide) puis acceptée", async ({ page }) => {
    const staff = await createTestStaff({ role: "SUPER_ADMIN", scope: "panel-legal-terms" });
    await loginAndEnter(page, staff, { kind: "platform" });
    await openContent(page, "terms");

    // Valeurs actuelles des variables.
    await expect(page.getByText("Valeur e2e").first()).toBeVisible();
    await expect(page.getByText("vide — bloque la publication")).toHaveCount(1);

    const body = page.locator("#legal-body");
    const current = await body.inputValue();
    await body.fill(`${current}\n\nMarqueur e2e RCCM : {{editeur.rccm}}`);
    await expect(page.getByTestId("legal-preview")).toContainText("Marqueur e2e RCCM");
    await expect(page.getByTestId("legal-preview")).toContainText("Variables vides");
    await expect(page.getByText("Modifications non enregistrées")).toBeVisible();
    await expect(page.getByRole("button", { name: "Publier", exact: true })).toBeDisabled();

    await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
    await expect(page.getByText("Brouillon enregistré.")).toBeVisible();
    await expectLastActivity({ type: "LEGAL_DRAFT_UPDATED", userId: staff.id, targetId: "terms" });

    // 422 : variable vide.
    await confirmPublication(page);
    const alert = page.getByRole("alert").filter({ hasText: "variables inconnues ou non renseignées" });
    await expect(alert).toContainText("Variables vides : editeur.rccm");

    // Renseigner le champ en base, republier (mineure : en vigueur tout de suite).
    await getDb().platformSettings.update({ where: { id: "singleton" }, data: { editeurRccm: "RC-E2E-1" } });
    await openContent(page, "terms");
    await confirmPublication(page);
    await expect(page.getByText("Version 2 publiée.")).toBeVisible();
    await expectLastActivity({ type: "LEGAL_VERSION_PUBLISHED", userId: staff.id, targetId: await versionId("terms", 2) });
    const row = page.getByRole("row", { name: /Version 2/ });
    await expect(row).toContainText("En vigueur");
    await expect(row).toContainText("Correction mineure");
  });

  test("service-terms : substantielle datée, e-mails enfilés, 409, annulation puis nouvelle publication", async ({ page }) => {
    const staff = await createTestStaff({ role: "SUPER_ADMIN", scope: "panel-legal-service" });
    const { owner } = await createTestOrgWithOwner({ scope: "panel-legal-service" });
    expect(owner.id).toBeTruthy();
    await loginAndEnter(page, staff, { kind: "platform" });
    await openContent(page, "service-terms");

    await page.getByRole("radio", { name: /Modification substantielle/ }).click();
    await expect(page.getByLabel("Date d'entrée en vigueur")).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    await expect(page.getByText("Un e-mail sera envoyé aux personnes concernées.")).toBeVisible();
    await confirmPublication(page);
    await expect(page.getByText("Version 2 publiée.")).toBeVisible();
    await expect(page.getByTestId("legal-upcoming")).toContainText("Version à venir");
    expect(await getDb().job.count({ where: { kind: LEGAL_EMAIL_KIND.VERSION_PUBLISHED } })).toBeGreaterThan(0);

    await expect(page.getByText("Une version à venir existe : annulez-la")).toBeVisible();
    await expect(page.getByRole("button", { name: "Publier", exact: true })).toBeDisabled();
    const forced = await page.request.post("/api/platform/legal/documents/service-terms/publish", { data: { change: "MINOR" } });
    expect(forced.status()).toBe(409);

    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "Annuler la version 2" }).click();
    await expect(page.getByText("Version annulée.")).toBeVisible();
    await expectLastActivity({ type: "LEGAL_VERSION_CANCELLED", userId: staff.id, targetId: await versionId("service-terms", 2) });
    await expect(page.getByRole("row", { name: /Version 2/ })).toContainText("Annulée");
    await expect(page.getByRole("button", { name: "Publier", exact: true })).toBeEnabled();

    await page.getByRole("radio", { name: /Correction mineure/ }).click();
    await confirmPublication(page);
    await expect(page.getByText("Version 3 publiée.")).toBeVisible();
  });

  test("historique : lecture d'une version, acceptations ; document informatif sans colonne", async ({ page }) => {
    const staff = await createTestStaff({ role: "SUPER_ADMIN", scope: "panel-legal-history" });
    const user = await createTestUser({ scope: "panel-legal-accept", verified: true });
    const v1 = await getDb().legalDocumentVersion.findFirstOrThrow({ where: { documentKey: "terms", number: 1 } });
    await getDb().legalRenderedText.upsert({ where: { sha256: E2E_TEXT_SHA }, create: { sha256: E2E_TEXT_SHA, content: "e2e" }, update: {} });
    const acceptance = await getDb().legalAcceptance.create({ data: { userId: user.id, versionId: v1.id, scopeKey: "", renderedTextHash: E2E_TEXT_SHA } });
    acceptanceIds.push(acceptance.id);

    await loginAndEnter(page, staff, { kind: "platform" });
    await openContent(page, "terms");
    await expect(page.getByRole("columnheader", { name: "Acceptations" })).toBeVisible();
    await expect(page.getByRole("row", { name: /Version 1/ }).getByRole("cell").nth(5)).toHaveText("1");

    await page.getByRole("row", { name: /Version 1/ }).getByRole("button", { name: /Lire/ }).click();
    const dialog = page.getByRole("dialog", { name: "Version 1" });
    await expect(dialog).toContainText("Variables affichées avec leurs valeurs actuelles.");
    await expect(dialog.locator("h1, h2").first()).toBeVisible();
    await dialog.getByRole("button", { name: "Fermer" }).click();
    await expect(dialog).toHaveCount(0);

    await openContent(page, "privacy");
    await expect(page.getByRole("columnheader", { name: "Acceptations" })).toHaveCount(0);
    await page.getByRole("radio", { name: /Modification substantielle/ }).click();
    await expect(page.getByRole("switch", { name: "Informer par e-mail" })).toHaveAttribute("aria-checked", "false");
    await expect(page.getByLabel("Date d'entrée en vigueur")).toHaveCount(0);
  });

  test("liste : dix pages, colonne Contenu, onglets des pages légales seulement", async ({ page }) => {
    const staff = await createTestStaff({ role: "SUPER_ADMIN", scope: "panel-legal-list" });
    await loginAndEnter(page, staff, { kind: "platform" });
    await page.goto("/platform/pages");
    await expect(page.getByRole("row")).toHaveCount(11);
    await expect(page.getByRole("columnheader", { name: "Contenu" })).toBeVisible();
    await expect(page.getByRole("row", { name: /Cookies/ })).toContainText("Version 1");
    await expect(page.getByRole("row", { name: /Conditions de service/ })).toContainText("Version 3");

    await page.goto("/platform/pages/cookies");
    await expect(page.getByRole("link", { name: "Contenu", exact: true })).toBeVisible();
    await page.goto("/platform/pages/about");
    await expect(page.getByRole("link", { name: "Contenu", exact: true })).toHaveCount(0);
  });

  test("onglet Contenu : pas de débordement à 360, 1024 et 1280 px, contrôles utilisables", async ({ page }, testInfo) => {
    const staff = await createTestStaff({ role: "SUPER_ADMIN", scope: "panel-legal-viewports" });
    await loginAndEnter(page, staff, { kind: "platform" });

    for (const width of [360, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });

      await page.goto("/platform/pages");
      await expectNoHorizontalScroll(page);
      await testInfo.attach(`liste-${width}`, { body: await page.screenshot(), contentType: "image/png" });

      await openContent(page, "cookies");
      await expectNoHorizontalScroll(page);
      await expectUsable(page, page.locator("#legal-body"), width);
      await expectUsable(page, page.getByRole("button", { name: "Enregistrer le brouillon" }), width, false);
      await expectUsable(page, page.getByRole("button", { name: /^Insérer/ }).first(), width);
      await testInfo.attach(`contenu-${width}`, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });

      const publish = page.getByRole("button", { name: "Publier", exact: true });
      await expectUsable(page, publish, width);
      expect((await publish.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expectUsable(page, page.getByRole("radio", { name: /Modification substantielle/ }), width);

      await publish.click();
      const confirm = page.getByRole("button", { name: "Confirmer la publication" });
      await expectUsable(page, confirm, width);
      await testInfo.attach(`confirmation-${width}`, { body: await page.screenshot(), contentType: "image/png" });
      await page.getByRole("dialog").getByRole("button", { name: "Annuler" }).click();

      // Historique : tableau dès 1280 px, cartes en dessous.
      const lire = page.getByRole("button", { name: /Lire/ }).first();
      await expectUsable(page, lire, width);
      if (width >= 1280) await expect(page.getByRole("columnheader", { name: "État" })).toBeVisible();
      else await expect(page.getByRole("columnheader", { name: "État" })).toBeHidden();
      await expectNoHorizontalScroll(page);
    }
  });
});
