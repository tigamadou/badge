import { test, expect } from "@playwright/test";
import {
  cleanupE2ETestData,
  createTestEvent,
  createTestEventMember,
  createTestOrgWithOwner,
  createTestUser,
  disconnectDb,
} from "../helpers/db";
import { loginAs, loginAsStaff } from "../helpers/auth";

// Socle rôles/permissions : les rôles système écrits par les helpers (roleId + enum hérité)
// ouvrent bien les espaces attendus. La page d'atterrissage de l'Imprimeur arrive avec le lot 2a.
test.describe("Transverse — Socle rôles et permissions", () => {
  test.afterAll(async () => {
    await cleanupE2ETestData();
    await disconnectDb();
  });

  test("Un STAFF_ADMIN voit /platform", async ({ page }) => {
    await loginAsStaff(page, { role: "STAFF_ADMIN", scope: "socle-admin" });
    await page.goto("/platform");
    await expect(page).toHaveURL(/\/platform/);
    await expect(page.getByRole("button", { name: /^déconnexion$/i })).toBeVisible();
  });

  test("Un STAFF_OBSERVER voit /platform", async ({ page }) => {
    await loginAsStaff(page, { role: "STAFF_OBSERVER", scope: "socle-observer" });
    await page.goto("/platform");
    await expect(page).toHaveURL(/\/platform/);
    await expect(page.getByRole("button", { name: /^déconnexion$/i })).toBeVisible();
  });

  test("Un OWNER n'a plus d'entrée Documentation dans le menu ; la page /docs reste atteignable", async ({ page }) => {
    const { orgId, owner } = await createTestOrgWithOwner({ scope: "socle-owner" });
    await loginAs(page, owner);
    await page.goto(`/org/${orgId}`);
    await expect(page).toHaveURL(new RegExp(`/org/${orgId}`));
    await expect(page.locator("aside, nav").getByRole("link", { name: /^documentation$/i })).toHaveCount(0);
    await page.goto(`/org/${orgId}/docs`);
    await expect(page.getByRole("heading", { name: "Documentation", level: 1 })).toBeVisible();
  });

  test("Menu plateforme : Sauvegardes et Pages pour SUPER_ADMIN seul, jamais Documentation", async ({ page, browser }) => {
    const menu = (p: import("@playwright/test").Page) => p.locator("aside, nav");
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "socle-sa-menu" });
    await page.goto("/platform");
    await expect(menu(page).locator('a[href="/platform/backups"]').first()).toBeVisible();
    await expect(menu(page).locator('a[href="/platform/pages"]').first()).toBeVisible();
    await expect(menu(page).getByRole("link", { name: /^documentation$/i })).toHaveCount(0);

    const other = await browser.newPage();
    await loginAsStaff(other, { role: "STAFF_ADMIN", scope: "socle-admin-menu" });
    await other.goto("/platform");
    await expect(menu(other).locator('a[href="/platform/backups"]')).toHaveCount(0);
    await expect(menu(other).locator('a[href="/platform/pages"]')).toHaveCount(0);
    await other.close();
  });

  test("Le lien « Voir le site » est dans l'en-tête des quatre espaces", async ({ page }) => {
    const siteLink = page.locator('a[aria-label="Voir le site"][href="/"]');

    await loginAsStaff(page, { role: "STAFF_OBSERVER", scope: "socle-site-staff" });
    await page.goto("/platform");
    await expect(siteLink).toHaveCount(1);

    const { orgId, owner } = await createTestOrgWithOwner({ scope: "socle-site-org" });
    await loginAs(page, owner);
    await page.goto(`/org/${orgId}`);
    await expect(siteLink).toHaveCount(1);

    const ev = await createTestEvent({ scope: "socle-site-ev" });
    const member = await createTestEventMember({ scope: "socle-site-ev", orgId: ev.orgId, eventId: ev.eventId, role: "ADMIN" });
    await loginAs(page, member);
    await page.goto(`/event/${ev.eventId}`);
    await expect(siteLink).toHaveCount(1);

    const participant = await createTestUser({ scope: "socle-site-acc", verified: true });
    await loginAs(page, participant);
    await page.goto("/account");
    await expect(siteLink).toHaveCount(1);
  });

  const VIEWPORTS = [
    { width: 360, height: 800, labelVisible: false },
    { width: 1024, height: 800, labelVisible: true },
    { width: 1280, height: 800, labelVisible: true },
  ];

  for (const vp of VIEWPORTS) {
    test(`Le lien « Voir le site » est visible, cliquable et sans débordement à ${vp.width} px`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const siteLink = page.locator('a[aria-label="Voir le site"][href="/"]');
      const label = siteLink.locator("span");

      const check = async (url: string) => {
        await page.goto(url);
        await expect(siteLink).toBeVisible();
        await expect(siteLink).toBeEnabled();
        if (vp.labelVisible) await expect(label).toBeVisible();
        else await expect(label).toBeHidden();
        const box = await siteLink.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width);
        const header = siteLink.locator("xpath=ancestor::header[1]");
        const overflow = await header.evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      };

      await loginAsStaff(page, { role: "STAFF_OBSERVER", scope: `socle-vp-staff-${vp.width}` });
      await check("/platform");

      const { orgId, owner } = await createTestOrgWithOwner({ scope: `socle-vp-org-${vp.width}` });
      await loginAs(page, owner);
      await check(`/org/${orgId}`);

      const ev = await createTestEvent({ scope: `socle-vp-ev-${vp.width}` });
      const member = await createTestEventMember({ scope: `socle-vp-ev-${vp.width}`, orgId: ev.orgId, eventId: ev.eventId, role: "ADMIN" });
      await loginAs(page, member);
      await check(`/event/${ev.eventId}`);

      const participant = await createTestUser({ scope: `socle-vp-acc-${vp.width}`, verified: true });
      await loginAs(page, participant);
      await check("/account");
    });
  }

  test("Un compte STAFF_PRINTER se connecte sans erreur serveur", async ({ page }) => {
    const responses: number[] = [];
    page.on("response", (r) => {
      if (r.status() >= 500) responses.push(r.status());
    });
    await loginAsStaff(page, { role: "STAFF_PRINTER", scope: "socle-printer" });
    expect(page.url()).not.toContain("/login");
    expect(responses).toEqual([]);
  });
});
