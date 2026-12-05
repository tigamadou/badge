import { test, expect, type APIRequestContext } from "@playwright/test";
import { cleanupE2ETestData, createTestOrgWithOwner, disconnectDb, getDb } from "../helpers/db";
import { loginAsOrgMember, loginAsStaff } from "../helpers/auth";
import { expectLastActivity } from "../helpers/audit";
import { toast } from "../helpers/feedback";
import { createTestEvent } from "../helpers/db";
import { expectNoHorizontalOverflow } from "../helpers/pagination";

// Mode maintenance (spec 46) : l'interrupteur ferme le site aux non-staff (503), le staff et les
// exceptions passent. La suite ne doit JAMAIS laisser le site fermé : l'état est restauré en
// beforeAll et en afterAll, puis on attend la réouverture (cache de 10 s du middleware).
test.describe.configure({ mode: "serial", retries: 0, timeout: 180_000 });

const MESSAGE = "E2E maintenance : retour à 18 h";

async function setMaintenance(enabled: boolean, message: string | null = null) {
  await getDb().platformSettings.upsert({
    where: { id: "singleton" },
    update: { maintenanceEnabled: enabled, maintenanceMessage: message },
    create: { id: "singleton", maintenanceEnabled: enabled, maintenanceMessage: message },
  });
}

async function waitForOpen(request: APIRequestContext) {
  await expect
    .poll(async () => (await request.get("/", { maxRedirects: 0 })).status(), { timeout: 20_000 })
    .not.toBe(503);
}

async function waitForClosed(request: APIRequestContext) {
  await expect.poll(async () => (await request.get("/", { maxRedirects: 0 })).status(), { timeout: 20_000 }).toBe(503);
}

test.describe("Platform — Mode maintenance", () => {
  let snapshot: { maintenanceEnabled: boolean; maintenanceMessage: string | null } | null = null;
  let orgId = "";

  test.beforeAll(async ({ request }) => {
    const current = await getDb().platformSettings.findUnique({
      where: { id: "singleton" },
      select: { maintenanceEnabled: true, maintenanceMessage: true },
    });
    snapshot = current;
    await setMaintenance(false);
    await waitForOpen(request);
    orgId = (await createTestOrgWithOwner({ scope: "maintenance" })).orgId;
  });

  test.afterAll(async ({ request }) => {
    await setMaintenance(snapshot?.maintenanceEnabled ?? false, snapshot?.maintenanceMessage ?? null);
    await waitForOpen(request).catch(() => undefined);
    await cleanupE2ETestData();
    await disconnectDb();
  });

  test("activation par l'interface, fermeture des non-staff, exceptions et staff", async ({ page, browser, request }) => {
    // Le non-staff se connecte avant la fermeture : /login est une exception, pas la page d'arrivée.
    const memberContext = await browser.newContext();
    const memberPage = await memberContext.newPage();
    await loginAsOrgMember(memberPage, { orgId, role: "MANAGER", scope: "maintenance-closed" });

    try {
      const admin = await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "maintenance" });
      await page.goto("/platform/settings?tab=maintenance");
      await page.getByLabel("Message affiché").fill(MESSAGE);
      await page.getByRole("switch", { name: "Fermer le site aux non-staff" }).click();
      await page.getByRole("button", { name: "Enregistrer" }).click();
      await expect(page.getByText("Le site sera fermé à tous les utilisateurs non-staff")).toBeVisible();
      await page.getByRole("button", { name: "Activer la maintenance" }).click();
      await expect(toast(page, "Réglage enregistré.")).toBeVisible();
      await expectLastActivity({ type: "MAINTENANCE_UPDATED", userId: admin.id });

      await page.reload();
      await expect(page.getByRole("status").filter({ hasText: "Mode maintenance activé" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Régler" })).toBeVisible();

      await waitForClosed(request);
      const home = await request.get("/");
      expect(home.headers()["retry-after"]).toBeTruthy();
      const body = await home.text();
      expect(body).toContain(MESSAGE);
      expect(body).toMatch(/<meta name="robots" content="noindex/);

      expect((await request.get("/verify/E2E-NOPE")).status()).toBe(503);
      const api = await request.get("/api/public/events/e2e-nope");
      expect(api.status()).toBe(503);
      expect(await api.json()).toEqual({ error: "MAINTENANCE" });

      for (const path of ["/login", "/api/health", "/api/auth/session", "/logo.png"]) {
        expect((await request.get(path)).status(), path).toBe(200);
      }
      expect((await request.post("/api/webhooks/fedapay", { data: {} })).status()).not.toBe(503);

      // Non-staff connecté : sa page d'organisation est fermée, la page de retour de paiement non.
      const orgPage = await memberPage.goto(`/org/${orgId}`);
      expect(orgPage?.status()).toBe(503);
      const ret = await memberPage.goto(`/org/${orgId}/subscription/return`);
      expect(ret?.status()).not.toBe(503);

      // Le staff passe partout, bandeau dans plusieurs espaces.
      expect((await page.goto("/"))?.status()).not.toBe(503);
      expect((await page.goto("/platform"))?.status()).toBe(200);
      await expect(page.getByRole("status").filter({ hasText: "Mode maintenance activé" })).toBeVisible();
      expect((await page.request.get("/api/platform/plans")).status()).not.toBe(503);
      expect((await page.goto(`/org/${orgId}`))?.status()).toBe(200);
      await expect(page.getByRole("status").filter({ hasText: "Mode maintenance activé" })).toBeVisible();
    } finally {
      await memberContext.close();
    }
  });

  test("désactivation par l'interface, sans confirmation", async ({ page, request }) => {
    try {
      const admin = await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "maintenance-off" });
      await page.goto("/platform/settings?tab=maintenance");
      await page.getByRole("switch", { name: "Fermer le site aux non-staff" }).click();
      await page.getByRole("button", { name: "Enregistrer" }).click();
      await expect(toast(page, "Réglage enregistré.")).toBeVisible();
      await expectLastActivity({ type: "MAINTENANCE_UPDATED", userId: admin.id });

      await waitForOpen(request);
      expect((await request.get("/")).status()).toBe(200);
      await page.reload();
      await expect(page.getByRole("status").filter({ hasText: "Mode maintenance activé" })).toHaveCount(0);
    } finally {
      await setMaintenance(false);
      await waitForOpen(request);
    }
  });

  // Contrôle responsive (plan 7, étape 5) : 360, 1024 et 1280 px, sans défilement horizontal.
  const VIEWPORTS = [360, 1024, 1280];
  const LONG_MESSAGE = "Maintenance programmée, retour prévu en soirée. ".repeat(10).trim();
  const LONG_URL = `https://exemple.org/${"a".repeat(60)}`;

  test("page /maintenance : message par défaut et message long à 360, 1024 et 1280 px", async ({ page, request }) => {
    try {
      for (const [message, expected] of [
        [null, "Nous revenons très rapidement."],
        [LONG_MESSAGE, LONG_MESSAGE.slice(0, 40)],
        [LONG_URL, LONG_URL.slice(0, 30)],
      ] as const) {
        await setMaintenance(true, message);
        await waitForClosed(request);
        for (const width of VIEWPORTS) {
          await page.setViewportSize({ width, height: 800 });
          await page.goto("/maintenance");
          await expect(page.getByRole("heading", { name: "Site en maintenance" })).toBeVisible();
          await expect(page.getByText(expected, { exact: false }).first()).toBeVisible();
          await expectNoHorizontalOverflow(page);
        }
      }
    } finally {
      await setMaintenance(false);
      await waitForOpen(request);
    }
  });

  test("bandeau des quatre espaces et formulaire des paramètres à 360, 1024 et 1280 px", async ({ page, request }) => {
    const ev = await createTestEvent({ scope: "maintenance-vp" });
    try {
      await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "maintenance-vp" });
      await setMaintenance(true, MESSAGE);
      await waitForClosed(request);
      const spaces = ["/platform", `/org/${ev.orgId}`, `/event/${ev.eventId}`, "/account"];
      for (const width of VIEWPORTS) {
        await page.setViewportSize({ width, height: 800 });
        for (const path of spaces) {
          await page.goto(path);
          await expect(page.getByRole("status").filter({ hasText: "Mode maintenance activé" }), `${path} @${width}`).toBeVisible();
          await expectNoHorizontalOverflow(page);
        }
        await page.goto("/platform/settings?tab=maintenance");
        await expect(page.getByLabel("Message affiché")).toBeVisible();
        await expect(page.getByRole("switch", { name: "Fermer le site aux non-staff" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Enregistrer" })).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }
    } finally {
      await setMaintenance(false);
      await waitForOpen(request);
    }
  });

  test("un Staff admin ne voit pas l'onglet et le PATCH direct répond 403", async ({ page }) => {
    await loginAsStaff(page, { role: "STAFF_ADMIN", scope: "maintenance-admin" });
    await page.goto("/platform/settings");
    await expect(page.getByRole("link", { name: "Maintenance" })).toHaveCount(0);
    const res = await page.request.patch("/api/platform/settings/maintenance", {
      data: { enabled: true, message: null },
    });
    expect(res.status()).toBe(403);
  });
});
