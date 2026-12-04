import { test, expect, type Page } from "@playwright/test";
import {
  cleanupE2ETestData,
  createTestEvent,
  createTestPrintLayout,
  createTestPrintRequest,
  createTestRegistration,
  createTestStaff,
  createTestUser,
  disconnectDb,
  getDb,
} from "../helpers/db";
import { loginAndEnter } from "../helpers/nav";
import { loginAs } from "../helpers/auth";
import { toast } from "../helpers/feedback";

function selectByLabel(page: Page, label: string) {
  return page.locator("label", { hasText: label }).locator("xpath=following-sibling::select").first();
}

// Une commande à l'avance payée avec deux badges.
async function paidOrder(scope: string, ctx: { orgId: string; eventId: string; categoryId: string }) {
  const organizer = await createTestUser({ scope: `${scope}-org`, verified: true });
  const registrationIds: string[] = [];
  for (let i = 0; i < 2; i++) {
    const u = await createTestUser({ scope: `${scope}-${i}`, verified: true, profile: true });
    registrationIds.push((await createTestRegistration({ eventId: ctx.eventId, userId: u.id, categoryId: ctx.categoryId, status: "APPROVED" })).id);
  }
  return createTestPrintRequest({
    eventId: ctx.eventId,
    orgId: ctx.orgId,
    createdById: organizer.id,
    status: "PAID",
    registrationIds,
  });
}

const rowOf = (page: Page, reference: string) => page.locator("tr", { hasText: reference });
const rowBox = (page: Page, reference: string) =>
  rowOf(page, reference).getByRole("checkbox", { name: `Sélectionner la commande ${reference}` });

async function openPending(page: Page) {
  await page.getByRole("link", { name: "Planches", exact: true }).click();
  await expect(page).toHaveURL(/\/platform\/print\/sheets\/pending$/);
}

// Pas de défilement horizontal de la page.
async function expectNoHorizontalScroll(page: Page) {
  const ok = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(ok).toBe(true);
}

// Page Planches — génération groupée (/platform/print/sheets/pending et /generated).
// Rôle : STAFF_PRINTER (print.sheets.read et print.sheets.generate). Aucun rôle système ne porte
// `print.sheets.read` sans `print.sheets.generate` : l'absence des cases sans ce droit est couverte par
// le test de composant OrderQueueTable.
test.describe("Platform — Planches : génération groupée", () => {
  test.afterAll(async () => {
    await cleanupE2ETestData();
    await disconnectDb();
  });

  test("Sélection, bilan, suivi réel de deux planches", async ({ page }) => {
    test.setTimeout(240_000);
    const ctx = await createTestEvent({ scope: "batch-sel" });
    const layout = await createTestPrintLayout({ scope: "batch-sel" });
    const [a, b, c] = [await paidOrder("batch-a", ctx), await paidOrder("batch-b", ctx), await paidOrder("batch-c", ctx)];
    // Planche en cours posée en base : ni cochable ni remplacée.
    const running = await paidOrder("batch-r", ctx);
    await getDb().printSheetGeneration.create({
      data: { eventId: ctx.eventId, printRequestId: running.id, layoutId: layout.id, status: "RUNNING", registrationIds: [] },
    });
    const staff = await createTestStaff({ scope: "batch-sel-staff", role: "STAFF_PRINTER" });
    await loginAndEnter(page, staff, { kind: "platform" });
    await openPending(page);

    await expect(rowBox(page, running.reference)).toHaveCount(0);
    await rowBox(page, a.reference).click();
    await rowBox(page, b.reference).click();
    await expect(rowBox(page, a.reference)).toHaveAttribute("aria-checked", "true");
    await expect(rowBox(page, c.reference)).toHaveAttribute("aria-checked", "false");

    // « Tout cocher » coche la page (hors ligne en cours), puis la décoche.
    const all = page.getByRole("checkbox", { name: "Tout cocher" });
    await all.click();
    await expect(rowBox(page, c.reference)).toHaveAttribute("aria-checked", "true");
    await expect(rowBox(page, running.reference)).toHaveCount(0);
    await all.click();
    await expect(rowBox(page, a.reference)).toHaveAttribute("aria-checked", "false");
    await rowBox(page, a.reference).click();
    await rowBox(page, b.reference).click();
    await expect(page.getByText("2 sélectionnée(s)")).toBeVisible();

    await page.getByRole("button", { name: "Générer la sélection" }).click();
    const dialog = page.getByRole("dialog", { name: "Générer les planches" });
    await expect(dialog).toContainText("2 commandes concernées");
    await selectByLabel(page, "Gabarit").selectOption(layout.id);
    await dialog.getByRole("button", { name: "Générer", exact: true }).click();
    await expect(dialog).toContainText("2 mises en file");

    const generations = await getDb().printSheetGeneration.findMany({ where: { printRequestId: { in: [a.id, b.id, c.id] } } });
    expect(generations.map((g) => g.printRequestId).sort()).toEqual([a.id, b.id].sort());

    await dialog.getByRole("button", { name: "Fermer", exact: true }).last().click();
    await expect(page.getByText("sélectionnée(s)")).toHaveCount(0);
    await expect(toast(page, `Planche de ${a.reference} prête`)).toBeVisible({ timeout: 180_000 });
    await expect(toast(page, `Planche de ${b.reference} prête`)).toBeVisible({ timeout: 180_000 });

    await page.getByRole("link", { name: "Générées" }).click();
    await expect(rowOf(page, a.reference)).toContainText("Prête", { timeout: 60_000 });
    await expect(rowOf(page, b.reference)).toContainText("Prête", { timeout: 60_000 });
  });

  test("Bilan mixte : une commande devenue non éligible est ignorée avec sa raison", async ({ page }) => {
    const ctx = await createTestEvent({ scope: "batch-mix" });
    const layout = await createTestPrintLayout({ scope: "batch-mix" });
    const ok = await paidOrder("batch-mix-ok", ctx);
    const bad = await paidOrder("batch-mix-bad", ctx);
    const staff = await createTestStaff({ scope: "batch-mix-staff", role: "STAFF_PRINTER" });
    await loginAndEnter(page, staff, { kind: "platform" });
    await openPending(page);

    await rowBox(page, ok.reference).click();
    await rowBox(page, bad.reference).click();
    await getDb().printRequest.update({ where: { id: bad.id }, data: { status: "SUBMITTED" } });
    await page.getByRole("button", { name: "Générer la sélection" }).click();
    const dialog = page.getByRole("dialog", { name: "Générer les planches" });
    await selectByLabel(page, "Gabarit").selectOption(layout.id);
    await dialog.getByRole("button", { name: "Générer", exact: true }).click();
    await expect(dialog).toContainText("1 mise en file, 1 ignorée");
    await expect(dialog).toContainText(bad.reference);
    await expect(dialog).toContainText("La commande doit être payée pour générer les planches");
    expect(await getDb().printSheetGeneration.count({ where: { printRequestId: ok.id } })).toBe(1);
    expect(await getDb().printSheetGeneration.count({ where: { printRequestId: bad.id } })).toBe(0);
  });

  test("Une planche existante n'est remplacée qu'après confirmation explicite", async ({ page }) => {
    const ctx = await createTestEvent({ scope: "batch-repl" });
    const layout = await createTestPrintLayout({ scope: "batch-repl" });
    const order = await paidOrder("batch-repl-o", ctx);
    const existing = await getDb().printSheetGeneration.create({
      data: {
        eventId: ctx.eventId,
        printRequestId: order.id,
        layoutId: layout.id,
        status: "DONE",
        fileKey: `print-sheets/orders/${order.id}.pdf`,
        sheetCount: 1,
        completedAt: new Date(),
        registrationIds: [],
      },
    });
    const staff = await createTestStaff({ scope: "batch-repl-staff", role: "STAFF_PRINTER" });
    await loginAndEnter(page, staff, { kind: "platform" });
    await page.getByRole("link", { name: "Planches", exact: true }).click();
    await page.getByRole("link", { name: "Générées" }).click();
    await expect(page).toHaveURL(/\/platform\/print\/sheets\/generated$/);

    await rowBox(page, order.reference).click();
    await page.getByRole("button", { name: "Générer la sélection" }).click();
    const dialog = page.getByRole("dialog", { name: "Générer les planches" });
    await expect(dialog).toContainText("1 planche existante sera remplacée");
    await selectByLabel(page, "Gabarit").selectOption(layout.id);
    const submit = dialog.getByRole("button", { name: "Générer", exact: true });
    await expect(submit).toBeDisabled();
    await dialog.getByRole("checkbox", { name: "Je confirme le remplacement" }).click();
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(dialog).toContainText("1 mise en file");

    const rows = await getDb().printSheetGeneration.findMany({ where: { printRequestId: order.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(existing.id);
  });

  test("Tout générer : seulement dans « À traiter », corps ALL_PENDING sans identifiant", async ({ page }) => {
    const ctx = await createTestEvent({ scope: "batch-all" });
    const layout = await createTestPrintLayout({ scope: "batch-all" });
    await paidOrder("batch-all-o", ctx);
    const staff = await createTestStaff({ scope: "batch-all-staff", role: "STAFF_PRINTER" });
    await loginAndEnter(page, staff, { kind: "platform" });
    await openPending(page);

    let body: unknown = null;
    // Pas d'envoi réel : la file de la base e2e peut contenir des commandes étrangères au test.
    await page.route("**/api/platform/print/sheets/batch", async (route) => {
      body = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          queued: 1,
          skipped: 1,
          results: [
            { requestId: "x", reference: "IMP-SIMULEE", status: "SKIPPED", reason: "GENERATION_IN_PROGRESS", message: "Une génération est déjà en cours pour cette commande" },
            { requestId: "y", reference: "IMP-OK", status: "QUEUED", generationId: "g" },
          ],
        }),
      });
    });
    await page.getByRole("button", { name: "Tout générer" }).click();
    const dialog = page.getByRole("dialog", { name: "Générer les planches" });
    await expect(dialog).toContainText(/\d+ commandes? concernées?/);
    await selectByLabel(page, "Gabarit").selectOption(layout.id);
    const submit = dialog.getByRole("button", { name: "Générer", exact: true });
    // Des planches en échec dans la file demandent une confirmation de remplacement.
    const confirm = dialog.getByRole("checkbox", { name: "Je confirme le remplacement" });
    if (await confirm.count()) await confirm.click();
    await submit.click();
    await expect(dialog).toContainText("1 mise en file, 1 ignorée");
    await expect(dialog).toContainText("IMP-SIMULEE");
    expect(body).toEqual({ layoutId: layout.id, selection: { mode: "ALL_PENDING" } });

    await dialog.getByRole("button", { name: "Fermer", exact: true }).last().click();
    await page.getByRole("link", { name: "Générées" }).click();
    await expect(page).toHaveURL(/\/platform\/print\/sheets\/generated$/);
    await expect(page.getByRole("button", { name: "Générer la sélection" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tout générer" })).toHaveCount(0);
  });

  test("Droits : STAFF_PRINTER voit les cases, un non-staff reçoit 403 sur l'API de lot", async ({ page }) => {
    const ctx = await createTestEvent({ scope: "batch-perm" });
    const order = await paidOrder("batch-perm-o", ctx);
    const staff = await createTestStaff({ scope: "batch-perm-staff", role: "STAFF_PRINTER" });
    await loginAndEnter(page, staff, { kind: "platform" });
    await openPending(page);
    await expect(rowBox(page, order.reference)).toBeVisible();
    await expect(page.getByRole("button", { name: "Générer la sélection" })).toBeDisabled();

    const participant = await createTestUser({ scope: "batch-perm-user", verified: true, profile: true });
    await loginAs(page, participant);
    const res = await page.request.post("/api/platform/print/sheets/batch", {
      data: { layoutId: "x", selection: { mode: "ALL_PENDING" } },
    });
    expect(res.status()).toBe(403);
  });

  test("Contrôle visuel : 360, 1024 et 1280 px sans défilement horizontal", async ({ page }, testInfo) => {
    const ctx = await createTestEvent({ scope: "batch-vis" });
    const layout = await createTestPrintLayout({ scope: "batch-vis" });
    const order = await paidOrder("batch-vis-o", ctx);
    const failed = await paidOrder("batch-vis-f", ctx);
    await getDb().printSheetGeneration.create({
      data: { eventId: ctx.eventId, printRequestId: failed.id, layoutId: layout.id, status: "FAILED", error: "Rendu impossible", registrationIds: [] },
    });
    const staff = await createTestStaff({ scope: "batch-vis-staff", role: "STAFF_PRINTER" });
    await loginAndEnter(page, staff, { kind: "platform" });
    await openPending(page);

    for (const width of [360, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await rowBox(page, order.reference).scrollIntoViewIfNeeded();
      if ((await rowBox(page, order.reference).getAttribute("aria-checked")) !== "true") await rowBox(page, order.reference).click();
      if ((await rowBox(page, failed.reference).getAttribute("aria-checked")) !== "true") await rowBox(page, failed.reference).click();
      await expectNoHorizontalScroll(page);
      await expect(page.getByRole("button", { name: "Générer la sélection" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Tout générer" })).toBeVisible();
      await testInfo.attach(`barre-${width}`, { body: await page.screenshot(), contentType: "image/png" });

      await page.getByRole("button", { name: "Générer la sélection" }).click();
      const dialog = page.getByRole("dialog", { name: "Générer les planches" });
      await expect(dialog).toContainText("1 planche existante sera remplacée");
      await expectNoHorizontalScroll(page);
      await testInfo.attach(`fenetre-${width}`, { body: await page.screenshot(), contentType: "image/png" });
      await dialog.getByRole("button", { name: "Annuler" }).click();
      await expect(dialog).toHaveCount(0);
    }

    // Bilan (réponse simulée, aucune génération réelle).
    await page.route("**/api/platform/print/sheets/batch", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          queued: 1,
          skipped: 1,
          results: [
            { requestId: "x", reference: order.reference, status: "SKIPPED", reason: "GENERATION_IN_PROGRESS", message: "Une génération est déjà en cours pour cette commande" },
            { requestId: "y", reference: failed.reference, status: "QUEUED", generationId: "g" },
          ],
        }),
      }),
    );
    for (const width of [360, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.getByRole("button", { name: "Générer la sélection" }).click();
      const dialog = page.getByRole("dialog", { name: "Générer les planches" });
      await selectByLabel(page, "Gabarit").selectOption(layout.id);
      await dialog.getByRole("checkbox", { name: "Je confirme le remplacement" }).click();
      await dialog.getByRole("button", { name: "Générer", exact: true }).click();
      await expect(dialog).toContainText("1 mise en file, 1 ignorée");
      await expectNoHorizontalScroll(page);
      await testInfo.attach(`bilan-${width}`, { body: await page.screenshot(), contentType: "image/png" });
      await dialog.getByRole("button", { name: "Fermer", exact: true }).last().click();
      await expect(dialog).toHaveCount(0);
      // Le bilan vide la sélection : on recoche pour la largeur suivante.
      await rowBox(page, order.reference).click();
      await rowBox(page, failed.reference).click();
    }
  });
});
