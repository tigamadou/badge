import { test, expect } from "@playwright/test";
import { cleanupE2ETestData, disconnectDb } from "../helpers/db";
import { loginAs, loginAsStaff } from "../helpers/auth";
import { toast } from "../helpers/feedback";
import { expectNoHorizontalOverflow } from "../helpers/pagination";
import {
  createBackupsReaderStaff,
  deleteBackupsReaderRole,
  resetBackupSettings,
  seedBackupSettings,
} from "../helpers/backups";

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
