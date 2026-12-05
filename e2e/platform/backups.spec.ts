import { test, expect } from "@playwright/test";
import { cleanupE2ETestData, disconnectDb, getDb } from "../helpers/db";
import { loginAs, loginAsStaff } from "../helpers/auth";
import { toast } from "../helpers/feedback";
import { expectNoHorizontalOverflow } from "../helpers/pagination";
import {
  createBackupsReaderStaff,
  deleteBackupsReaderRole,
  createTestBackup,
  deleteTestBackups,
  remoteBackupExists,
  resetBackupSettings,
  seedBackupSettings,
  seedFtpSettings,
  uploadRemoteBackup,
} from "../helpers/backups";
import { readFile } from "node:fs/promises";

// Page /platform/backups, blocs « Serveur FTP » et « Planification » (SUPER_ADMIN seul ; lecture
// seule avec backups.read). Le test de connexion parle au vrai serveur `ftp` de la stack.
test.describe("Platform — Sauvegardes (reglages)", () => {
  test.beforeEach(resetBackupSettings);

  test.afterAll(async () => {
    await resetBackupSettings();
    await deleteBackupsReaderRole();
    await cleanupE2ETestData();
    await disconnectDb();
  });

  test("acces : SUPER_ADMIN voit l'entree de menu et la page ; STAFF_ADMIN est renvoye", async ({ page }) => {
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "e2e-backups-sa" });
    await page.goto("/platform");
    await expect(page.getByRole("link", { name: "Sauvegardes" }).first()).toBeVisible();
    await page.goto("/platform/backups");
    await expect(page.getByRole("heading", { name: "Sauvegardes", level: 1 })).toBeVisible();
    await expect(page.getByText("Serveur FTP", { exact: true })).toBeVisible();
    await expect(page.getByText("Planification", { exact: true })).toBeVisible();
  });

  test("STAFF_ADMIN : pas d'entree, redirection vers /platform", async ({ page }) => {
    await loginAsStaff(page, { role: "STAFF_ADMIN", scope: "e2e-backups-admin" });
    await page.goto("/platform");
    await expect(page.getByRole("link", { name: "Sauvegardes" })).toHaveCount(0);
    await page.goto("/platform/backups");
    await expect(page).toHaveURL(/\/platform$/);
  });

  test("reglages et test reussi, statut persistant, mot de passe jamais reaffiche", async ({ page }) => {
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "e2e-backups-ok" });
    await page.goto("/platform/backups");

    await page.getByLabel("Hôte", { exact: true }).fill("ftp");
    await page.getByLabel("Port", { exact: true }).fill("21");
    await page.getByLabel("Utilisateur").fill("badge");
    await page.getByLabel(/Mot de passe/).fill("badge");
    await page.getByLabel("Dossier distant").fill(`/badge-${process.env.AGENT_LOT ?? "dev"}`);
    await page.getByRole("switch", { name: /FTPS/ }).click();
    await expect(page.getByText(/transitent en clair/)).toBeVisible();
    await page.getByRole("button", { name: "Enregistrer" }).first().click();
    await expect(toast(page, "Réglages du serveur FTP enregistrés.")).toBeVisible();

    await expect(page.getByLabel(/Mot de passe/)).toHaveValue("");
    await expect(page.getByText("rempli — saisir pour remplacer")).toBeVisible();
    const api = await page.request.get("/api/platform/backups/settings");
    expect(await api.text()).not.toContain("ftpPassword\"");

    await expect(page.getByTestId("ftp-check-status")).toHaveText("Jamais testé");
    await page.getByRole("button", { name: "Tester la connexion" }).click();
    await expect(page.getByTestId("ftp-check-status")).toContainText("réussi");
    await page.reload();
    await expect(page.getByTestId("ftp-check-status")).toContainText("réussi");
  });

  test("test en echec : message en francais sans le mot de passe ; changer l'hote efface le statut", async ({ page }) => {
    await seedBackupSettings({ ftpPassword: "mauvais-pw-e2e-xyz" });
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "e2e-backups-ko" });
    await page.goto("/platform/backups");
    await page.getByRole("button", { name: "Tester la connexion" }).click();
    const status = page.getByTestId("ftp-check-status");
    await expect(status).toContainText("échec");
    await expect(status).toContainText("Identifiant ou mot de passe refusé");
    expect(await page.locator("body").innerText()).not.toContain("mauvais-pw-e2e-xyz");

    await page.getByLabel("Hôte", { exact: true }).fill("ftp.invalide.test");
    await page.getByRole("button", { name: "Enregistrer" }).first().click();
    await expect(toast(page, "Réglages du serveur FTP enregistrés.")).toBeVisible();
    await expect(status).toHaveText("Jamais testé");
  });

  test("FTPS actif par defaut ; l'eteindre affiche l'avertissement, le rallumer le retire", async ({ page }) => {
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "e2e-backups-ftps" });
    await page.goto("/platform/backups");
    const sw = page.getByRole("switch", { name: /FTPS/ });
    await expect(sw).toHaveAttribute("aria-checked", "true");
    await expect(page.getByText(/transitent en clair/)).toHaveCount(0);
    await sw.click();
    await expect(page.getByText(/transitent en clair/)).toBeVisible();
    await sw.click();
    await expect(page.getByText(/transitent en clair/)).toHaveCount(0);
  });

  test("planification : prochaine execution, champs conditionnels, avertissement sans FTP", async ({ page }) => {
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "e2e-backups-plan" });
    await page.goto("/platform/backups");
    await expect(page.getByTestId("next-run")).toContainText("Aucune");

    await page.getByLabel("Périodicité").selectOption("DAILY");
    await page.getByLabel(/^Heure/).fill("2");
    await page.getByRole("button", { name: "Enregistrer" }).last().click();
    await expect(toast(page, "Planification enregistrée.")).toBeVisible();
    await expect(page.getByTestId("next-run")).toContainText("02:00");
    await expect(page.getByTestId("next-run")).toContainText("heure du Bénin");
    await expect(page.getByText("Aucune sauvegarde ne partira tant que le serveur FTP n'est pas configuré")).toBeVisible();

    await page.getByLabel("Périodicité").selectOption("WEEKLY");
    await expect(page.getByLabel("Jour de la semaine")).toBeVisible();
    await expect(page.getByLabel(/Jour du mois/)).toHaveCount(0);
    await page.getByLabel("Périodicité").selectOption("MONTHLY");
    await expect(page.getByLabel(/Jour du mois/)).toBeVisible();

    await page.getByLabel("Périodicité").selectOption("DISABLED");
    await page.getByRole("button", { name: "Enregistrer" }).last().click();
    await expect(page.getByTestId("next-run")).toContainText("Aucune");
  });

  test("lecture seule : champs inactifs, aucun bouton, PATCH refuse", async ({ page }) => {
    const reader = await createBackupsReaderStaff("e2e-backups-reader");
    await loginAs(page, reader);
    await page.goto("/platform/backups");
    await expect(page.getByText(/affichés en lecture seule/).first()).toBeVisible();
    await expect(page.getByLabel("Hôte", { exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Enregistrer" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Tester la connexion" })).toHaveCount(0);
    const res = await page.request.patch("/api/platform/backups/settings", { data: { retention: 3 } });
    expect(res.status()).toBe(403);
  });

  for (const width of [360, 1024, 1280]) {
    test(`largeur ${width} px : pas de debordement, champs FTP et planification utilisables`, async ({ page }) => {
      await seedBackupSettings({ ftpSecure: true });
      await page.setViewportSize({ width, height: 800 });
      await loginAsStaff(page, { role: "SUPER_ADMIN", scope: `e2e-backups-w${width}` });
      await page.goto("/platform/backups");
      await expect(page.getByRole("heading", { name: "Sauvegardes", level: 1 })).toBeVisible();

      const host = page.getByLabel("Hôte", { exact: true });
      for (const field of [
        host,
        page.getByLabel("Port", { exact: true }),
        page.getByLabel("Utilisateur"),
        page.getByLabel(/Mot de passe/),
        page.getByLabel("Dossier distant"),
        page.getByRole("button", { name: "Tester la connexion" }),
        page.getByLabel("Périodicité"),
      ]) {
        await field.scrollIntoViewIfNeeded();
        await expect(field).toBeVisible();
      }
      await expect(page.getByRole("button", { name: "Tester la connexion" })).toBeEnabled();
      await expect(host).toBeEnabled();
      await host.fill("ftp.exemple.test");
      await expect(host).toHaveValue("ftp.exemple.test");

      const sw = page.getByRole("switch", { name: /FTPS/ });
      await expect(sw).toHaveAttribute("aria-checked", "true");
      await sw.click();
      await expect(sw).toHaveAttribute("aria-checked", "false");
      const warning = page.getByText(/transitent en clair/);
      await warning.scrollIntoViewIfNeeded();
      await expect(warning).toBeVisible();

      const periodicity = page.getByLabel("Périodicité");
      await periodicity.selectOption("WEEKLY");
      const weekday = page.getByLabel("Jour de la semaine");
      await weekday.scrollIntoViewIfNeeded();
      await expect(weekday).toBeVisible();
      await expect(page.getByLabel(/^Heure/)).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });
  }
});

// Bloc « Sauvegardes » : creation, liste, telechargement et suppression (serveur `ftp` et worker reels).
test.describe("Platform — Sauvegardes (liste, telechargement et suppression)", () => {
  let restoreSettings: (() => Promise<void>) | null = null;

  test.beforeEach(async () => {
    await deleteTestBackups();
  });

  test.afterEach(async () => {
    if (restoreSettings) await restoreSettings();
    restoreSettings = null;
  });

  test.afterAll(async () => {
    await deleteTestBackups();
    await resetBackupSettings();
    await cleanupE2ETestData();
    await disconnectDb();
  });

  test("bout en bout : lancer, voir la ligne reussie, telecharger, annuler puis supprimer", async ({ page }) => {
    test.setTimeout(240_000);
    restoreSettings = await seedFtpSettings();
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "e2e-backups-flow" });
    await page.goto("/platform/backups");

    const create = page.getByRole("button", { name: "Nouvelle sauvegarde" });
    await expect(page.getByText("Aucune sauvegarde pour le moment.")).toBeVisible();
    await create.click();
    await expect(toast(page, "Sauvegarde lancée.")).toBeVisible();
    const row = page.getByRole("row").filter({ hasText: "Manuelle" });
    await expect(row).toHaveCount(1);
    await expect(create).toBeDisabled();

    // Sans recharger : le rafraichissement automatique amene la ligne a « Réussie ».
    await expect(row).toContainText("Réussie", { timeout: 180_000 });
    await expect(row).not.toContainText("—");
    await expect(create).toBeEnabled();

    const backup = await getDb().backup.findFirstOrThrow({ where: { status: "DONE" } });
    const fileName = backup.fileName!;
    const downloadPromise = page.waitForEvent("download");
    await row.getByRole("link", { name: "Télécharger" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^badge-\d{8}-\d{6}\.tar$/);
    const content = await readFile(await download.path());
    expect(content.length).toBe(Number(backup.sizeBytes));
    expect(content.includes("manifest.json")).toBe(true);
    expect(await remoteBackupExists(fileName)).toBe(true);

    await row.getByRole("button", { name: "Supprimer" }).click();
    const dialog = page.getByRole("dialog", { name: "Supprimer la sauvegarde ?" });
    await expect(dialog).toContainText(fileName);
    await dialog.getByRole("button", { name: "Annuler" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row).toHaveCount(1);

    await row.getByRole("button", { name: "Supprimer" }).click();
    await dialog.getByRole("button", { name: "Supprimer" }).click();
    await expect(page.getByText("Aucune sauvegarde pour le moment.")).toBeVisible();
    expect(await remoteBackupExists(fileName)).toBe(false);
    expect(await getDb().backup.count({ where: { id: backup.id } })).toBe(0);
    for (const type of ["BACKUP_REQUESTED", "BACKUP_DOWNLOADED", "BACKUP_DELETED"] as const) {
      expect(await getDb().activityLog.count({ where: { type, targetId: backup.id } })).toBe(1);
    }
  });

  test("sauvegarde existante : telechargement fidele puis suppression du fichier distant", async ({ page }) => {
    restoreSettings = await seedFtpSettings();
    const fileName = "badge-20260101-000000.tar";
    const content = Buffer.from("contenu e2e manifest.json ".repeat(100));
    await uploadRemoteBackup(fileName, content);
    const backup = await createTestBackup({
      status: "DONE",
      fileName,
      sizeBytes: BigInt(content.length),
      startedAt: new Date(),
      finishedAt: new Date(),
    });
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "e2e-backups-existing" });
    await page.goto("/platform/backups");
    const row = page.getByRole("row").filter({ hasText: "Réussie" });
    const downloadPromise = page.waitForEvent("download");
    await row.getByRole("link", { name: "Télécharger" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(fileName);
    expect((await readFile(await download.path())).equals(content)).toBe(true);
    await row.getByRole("button", { name: "Supprimer" }).click();
    await page.getByRole("dialog", { name: "Supprimer la sauvegarde ?" }).getByRole("button", { name: "Supprimer" }).click();
    await expect(page.getByText("Aucune sauvegarde pour le moment.")).toBeVisible();
    expect(await remoteBackupExists(fileName)).toBe(false);
    expect(await getDb().backup.count({ where: { id: backup.id } })).toBe(0);
  });

  test("409 : une sauvegarde en cours desactive le bouton et refuse le POST", async ({ page }) => {
    restoreSettings = await seedFtpSettings();
    await createTestBackup({ status: "RUNNING", lockedBy: "e2e-factice", heartbeatAt: new Date(), startedAt: new Date() });
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "e2e-backups-409" });
    await page.goto("/platform/backups");
    await expect(page.getByRole("button", { name: "Nouvelle sauvegarde" })).toBeDisabled();
    const res = await page.request.post("/api/platform/backups");
    expect(res.status()).toBe(409);
    expect((await res.json()).error).toBe("BACKUP_IN_PROGRESS");
  });

  test("sans FTP configure : bouton desactive avec l'aide, POST refuse en 422", async ({ page }) => {
    await resetBackupSettings();
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "e2e-backups-noftp" });
    await page.goto("/platform/backups");
    await expect(page.getByRole("button", { name: "Nouvelle sauvegarde" })).toBeDisabled();
    await expect(page.getByText("Configurez d'abord le serveur FTP.")).toBeVisible();
    const res = await page.request.post("/api/platform/backups");
    expect(res.status()).toBe(422);
  });

  test("ligne en echec : message, Supprimer sans Telecharger, suppression sans fichier distant", async ({ page }) => {
    restoreSettings = await seedFtpSettings();
    await createTestBackup({ status: "FAILED", error: "Connexion FTP refusée.", startedAt: new Date(), finishedAt: new Date() });
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "e2e-backups-failed" });
    await page.goto("/platform/backups");
    const row = page.getByRole("row").filter({ hasText: "Échec" });
    await expect(row).toContainText("Connexion FTP refusée.");
    await expect(row.getByRole("link", { name: "Télécharger" })).toHaveCount(0);
    await row.getByRole("button", { name: "Supprimer" }).click();
    await page.getByRole("dialog", { name: "Supprimer la sauvegarde ?" }).getByRole("button", { name: "Supprimer" }).click();
    await expect(page.getByText("Aucune sauvegarde pour le moment.")).toBeVisible();
  });

  test("pagination : 12 lignes, 10 puis 2", async ({ page }) => {
    for (let i = 0; i < 12; i++) {
      await createTestBackup({ createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)) });
    }
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "e2e-backups-pages" });
    await page.goto("/platform/backups");
    await expect(page.getByRole("row").filter({ hasText: "Échec" })).toHaveCount(10);
    await page.getByRole("button", { name: "Page suivante" }).click();
    await expect(page.getByRole("row").filter({ hasText: "Échec" })).toHaveCount(2);
  });

  test("STAFF_ADMIN : redirige vers /platform en URL directe", async ({ page }) => {
    await loginAsStaff(page, { role: "STAFF_ADMIN", scope: "e2e-backups-nomanage" });
    await page.goto("/platform/backups");
    await expect(page).toHaveURL(/\/platform$/);
  });

  test("lecture seule : tableau visible, aucun bouton ; actions refusees par l'API", async ({ page }) => {
    const reader = await createBackupsReaderStaff("e2e-backups-ro-list");
    await createTestBackup({ status: "DONE", fileName: "badge-20260101-000000.tar", sizeBytes: BigInt(1024) });
    await loginAs(page, reader);
    await page.goto("/platform/backups");
    await expect(page.getByRole("row").filter({ hasText: "Réussie" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Nouvelle sauvegarde" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Télécharger" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Supprimer" })).toHaveCount(0);
    expect((await page.request.post("/api/platform/backups")).status()).toBe(403);
  });

  for (const width of [360, 1024, 1280]) {
    test(`largeur ${width} px : tableau dans son cadre, pas de debordement de la page`, async ({ page }, testInfo) => {
      restoreSettings = await seedFtpSettings();
      await createTestBackup({
        status: "FAILED",
        error: "Connexion FTP refusée. ".repeat(20),
        startedAt: new Date(),
        finishedAt: new Date(),
      });
      await createTestBackup({ status: "DONE", fileName: "badge-20260101-000000.tar", sizeBytes: BigInt(4_500_000), startedAt: new Date(), finishedAt: new Date() });
      await createTestBackup({ status: "RUNNING", lockedBy: "e2e-factice", heartbeatAt: new Date(), startedAt: new Date() });
      await page.setViewportSize({ width, height: 900 });
      await loginAsStaff(page, { role: "SUPER_ADMIN", scope: `e2e-backups-vw${width}` });
      await page.goto("/platform/backups");
      const section = page.getByRole("heading", { name: "Sauvegardes", level: 2 });
      await section.scrollIntoViewIfNeeded();
      await expect(page.getByRole("button", { name: "Nouvelle sauvegarde" })).toBeVisible();
      await expect(page.getByRole("row").filter({ hasText: "Réussie" }).getByRole("link", { name: "Télécharger" })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: testInfo.outputPath(`backups-${width}.png`), fullPage: true });
    });
  }
});
