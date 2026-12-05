import { test, expect, type Locator, type Page } from "@playwright/test";
import {
  cleanupE2ETestData,
  createTestEvent,
  createTestEventMember,
  createTestOrgMember,
  createTestOrgWithOwner,
  createTestUser,
  disconnectDb,
} from "../helpers/db";
import { loginAs, loginAsStaff } from "../helpers/auth";

const HELP = "Aide sur cette page";
// Ralentit l animation pour observer les etats intermediaires sans course (jamais de delai fixe).
const slowPanel = (page: Page) => page.addStyleTag({ content: ":root{--page-doc-duration:1500ms}" });
const animationsDone = (target: Locator) =>
  target.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)).then(() => undefined));
const animationNames = (target: Locator) =>
  target.evaluate((el) => el.getAnimations().map((a) => (a as CSSAnimation).animationName));
const DIALOG = '[role="dialog"]';

const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe("Documentation des pages", () => {
  test.afterAll(async () => {
    await cleanupE2ETestData();
    await disconnectDb();
  });

  test("OWNER : le bouton « ? » ouvre le panneau, Échap le ferme et le focus revient au bouton", async ({ page }) => {
    const { orgId, owner } = await createTestOrgWithOwner({ scope: "pd-owner" });
    await loginAs(page, owner);
    await page.goto(`/org/${orgId}/members`);

    const button = page.getByRole("button", { name: HELP });
    await expect(button).toBeVisible();
    await button.click();
    const panel = page.getByRole("dialog");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Membres" })).toBeVisible();
    await expect(panel.getByText("Mise à jour le")).toBeVisible();
    await expect(panel.getByText("Inviter un membre").first()).toBeVisible();
    await expect(panel.getByRole("link", { name: "Toute la documentation" })).toHaveAttribute("href", `/org/${orgId}/docs`);

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(button).toBeFocused();
  });

  test("AUDITOR : le bloc réservé à org.members.manage est absent du panneau", async ({ page }) => {
    const { orgId } = await createTestOrgWithOwner({ scope: "pd-auditor" });
    const auditor = await createTestOrgMember({ scope: "pd-auditor", orgId, role: "AUDITOR" });
    await loginAs(page, auditor);
    await page.goto(`/org/${orgId}/members`);

    await page.getByRole("button", { name: HELP }).click();
    const panel = page.getByRole("dialog");
    await expect(panel.getByRole("heading", { name: "Membres" })).toBeVisible();
    await expect(panel.getByText("Le tableau")).toBeVisible();
    await expect(panel.getByText("Inviter un membre")).toHaveCount(0);
    await expect(panel.getByText("Retirer")).toHaveCount(0);
  });

  test("page sans doc : pas de bouton ; la section Documentation liste et lit les docs ; doc inexistante : 404", async ({ page }) => {
    const { orgId, owner } = await createTestOrgWithOwner({ scope: "pd-list" });
    await loginAs(page, owner);

    await page.goto(`/org/${orgId}/docs`);
    await expect(page.getByRole("heading", { name: "Documentation", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: HELP })).toHaveCount(0);

    await page.locator(`a[href="/org/${orgId}/docs/members"]`).click();
    await page.waitForURL(`**/org/${orgId}/docs/members`);
    await expect(page.getByRole("heading", { name: "Membres", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Documentation" }).first()).toBeVisible();

    const res = await page.goto(`/org/${orgId}/docs/inexistante`);
    expect(res?.status()).toBe(404);
  });

  test("plateforme, évènement et compte : la section Documentation répond 200", async ({ page }) => {
    const staffPage = page;
    await loginAsStaff(staffPage, { role: "STAFF_OBSERVER", scope: "pd-platform" });
    const platform = await staffPage.goto("/platform/docs");
    expect(platform?.status()).toBe(200);
    await expect(staffPage.getByRole("heading", { name: "Documentation", level: 1 })).toBeVisible();
    await expect(staffPage.locator("main a[href^='/platform/docs/']").first()).toBeVisible();
    expect((await staffPage.goto("/platform/docs/inexistante"))?.status()).toBe(404);

    const { orgId, eventId } = await createTestEvent({ scope: "pd-event" });
    const member = await createTestEventMember({ scope: "pd-event", eventId, orgId, role: "VIEWER" });
    await staffPage.context().clearCookies();
    await loginAs(staffPage, member);
    const event = await staffPage.goto(`/event/${eventId}/docs`);
    expect(event?.status()).toBe(200);
    await expect(staffPage.getByRole("heading", { name: "Documentation", level: 1 })).toBeVisible();

    const user = await createTestUser({ scope: "pd-account", verified: true });
    await staffPage.context().clearCookies();
    await loginAs(staffPage, user);
    const account = await staffPage.goto("/account/docs");
    expect(account?.status()).toBe(200);
    await expect(staffPage.getByRole("heading", { name: "Documentation", level: 1 })).toBeVisible();
  });

  for (const [width, height] of [
    [375, 812],
    [1024, 768],
    [1280, 800],
  ] as const) {
    test(`mise en page du panneau à ${width} px`, async ({ page }) => {
      const { orgId, owner } = await createTestOrgWithOwner({ scope: `pd-vp-${width}` });
      await page.setViewportSize({ width, height });
      await loginAs(page, owner);
      await page.goto(`/org/${orgId}/members`);
      await page.getByRole("button", { name: HELP }).click();
      const panel = page.getByRole("dialog");
      await animationsDone(panel);
      await expect(panel.getByRole("heading", { name: "Membres" })).toBeVisible();
      const box = await panel.boundingBox();
      expect(box).not.toBeNull();
      if (width === 375) {
        expect(Math.round(box!.width)).toBe(375);
        expect(Math.round(box!.height)).toBe(height);
      } else {
        expect(box!.width).toBeLessThan(width);
        expect(Math.round(box!.x + box!.width)).toBe(width);
      }
      expect(await noHorizontalScroll(page)).toBe(true);
    });
  }
  test("entrée : le panneau et le calque glissent et s'estompent", async ({ page }) => {
    const { orgId, owner } = await createTestOrgWithOwner({ scope: "pd-enter" });
    await loginAs(page, owner);
    await page.goto(`/org/${orgId}/members`);
    await slowPanel(page);
    await page.getByRole("button", { name: HELP }).click();
    const panel = page.locator(DIALOG);
    await expect(panel).toBeVisible();
    await expect(page.locator("[data-state]")).toHaveAttribute("data-state", "open");
    expect(await animationNames(panel)).toContain("page-doc-drawer-in");
    expect(await animationNames(page.locator(".page-doc-overlay"))).toContain("page-doc-overlay-in");
  });

  test("sortie : focus rendu au bouton, panneau inerte puis démonté", async ({ page }) => {
    const { orgId, owner } = await createTestOrgWithOwner({ scope: "pd-exit" });
    await loginAs(page, owner);
    await page.goto(`/org/${orgId}/members`);
    await slowPanel(page);
    const button = page.getByRole("button", { name: HELP });
    await button.click();
    const panel = page.locator(DIALOG);
    await expect(panel).toBeVisible();
    await animationsDone(panel);

    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
    const root = page.locator("[data-state]");
    await expect(root).toHaveAttribute("data-state", "closed");
    await expect(root).toHaveAttribute("aria-hidden", "true");
    expect(await animationNames(panel)).toContain("page-doc-drawer-out");
    expect(await animationNames(page.locator(".page-doc-overlay"))).toContain("page-doc-overlay-out");

    await page.keyboard.press("Tab");
    await expect(panel.locator(":focus")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(root).toHaveAttribute("data-state", "closed");
    expect(await root.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");

    await expect(page.locator(DIALOG)).toHaveCount(0);
  });

  test("fermeture par la croix puis par le calque : sortie puis démontage", async ({ page }) => {
    const { orgId, owner } = await createTestOrgWithOwner({ scope: "pd-close" });
    await loginAs(page, owner);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/org/${orgId}/members`);
    const button = page.getByRole("button", { name: HELP });

    await button.click();
    await expect(page.locator(DIALOG)).toBeVisible();
    await page.locator(DIALOG).getByRole("button", { name: "Fermer l'aide" }).click();
    await expect(page.locator(DIALOG)).toHaveCount(0);
    await expect(button).toBeFocused();

    await button.click();
    await expect(page.locator(DIALOG)).toBeVisible();
    await animationsDone(page.locator(DIALOG));
    await page.mouse.click(5, 300);
    await expect(page.locator(DIALOG)).toHaveCount(0);
  });

  test("rouvrir pendant la sortie annule le démontage", async ({ page }) => {
    const { orgId, owner } = await createTestOrgWithOwner({ scope: "pd-reopen" });
    await loginAs(page, owner);
    await page.goto(`/org/${orgId}/members`);
    await slowPanel(page);
    const button = page.getByRole("button", { name: HELP });
    await button.click();
    await animationsDone(page.locator(DIALOG));
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-state]")).toHaveAttribute("data-state", "closed");
    await button.click();
    await expect(page.locator("[data-state]")).toHaveAttribute("data-state", "open");
    await expect(page.getByRole("button", { name: "Fermer l'aide" })).toBeFocused();
    await animationsDone(page.locator(DIALOG));
    await expect(page.locator(DIALOG)).toBeVisible();
  });

  test("mouvement réduit : aucune animation, démontage immédiat", async ({ page }) => {
    const { orgId, owner } = await createTestOrgWithOwner({ scope: "pd-reduced" });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await loginAs(page, owner);
    await page.goto(`/org/${orgId}/members`);
    await slowPanel(page);
    await page.getByRole("button", { name: HELP }).click();
    const panel = page.locator(DIALOG);
    await expect(panel).toBeVisible();
    expect(await panel.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    await page.keyboard.press("Escape");
    await expect(page.locator(DIALOG)).toHaveCount(0);
  });

  test("focus piégé : Tab et Maj+Tab bouclent dans le panneau", async ({ page }) => {
    const { orgId, owner } = await createTestOrgWithOwner({ scope: "pd-trap" });
    await loginAs(page, owner);
    await page.goto(`/org/${orgId}/members`);
    await page.getByRole("button", { name: HELP }).click();
    const panel = page.locator(DIALOG);
    await expect(panel.getByText("Mise à jour le")).toBeVisible();
    await animationsDone(panel);
    const close = panel.getByRole("button", { name: "Fermer l'aide" });
    await expect(close).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(panel.getByRole("link", { name: "Toute la documentation" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
  });

  test("changement de route : le panneau se ferme au retour en arrière", async ({ page }) => {
    const { orgId, owner } = await createTestOrgWithOwner({ scope: "pd-route" });
    await loginAs(page, owner);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/org/${orgId}/members`);
    await page.locator(`a[href="/org/${orgId}/roles"]`).first().click();
    await page.waitForURL(`**/org/${orgId}/roles`);
    await page.getByRole("button", { name: HELP }).click();
    await expect(page.locator(DIALOG)).toBeVisible();
    await page.goBack();
    await page.waitForURL(`**/org/${orgId}/members`);
    await expect(page.locator(DIALOG)).toHaveCount(0);
  });

  for (const [width, height] of [
    [360, 740],
    [1024, 768],
    [1280, 800],
  ] as const) {
    test(`contrôle visuel du panneau à ${width} px`, async ({ page }, testInfo) => {
      const { orgId, owner } = await createTestOrgWithOwner({ scope: `pd-shot-${width}` });
      await page.setViewportSize({ width, height });
      await loginAs(page, owner);
      await page.goto(`/org/${orgId}/members`);
      await slowPanel(page);
      const snap = async (name: string) =>
        testInfo.attach(`${name}-${width}`, { body: await page.screenshot(), contentType: "image/png" });

      await page.getByRole("button", { name: HELP }).click();
      const panel = page.locator(DIALOG);
      await expect(panel).toBeVisible();
      // Mi-parcours : on fige les animations a 50 % pour une capture deterministe.
      await panel.evaluate((el) => el.getAnimations().forEach((a) => { a.pause(); a.currentTime = 750; }));
      await page.locator(".page-doc-overlay").evaluate((el) => el.getAnimations().forEach((a) => { a.pause(); a.currentTime = 750; }));
      await snap("entree-mi-parcours");
      await panel.evaluate((el) => el.getAnimations().forEach((a) => a.finish()));
      await page.locator(".page-doc-overlay").evaluate((el) => el.getAnimations().forEach((a) => a.finish()));
      await expect(panel.getByText("Mise à jour le")).toBeVisible();
      await snap("ouvert");
      expect(await noHorizontalScroll(page)).toBe(true);

      await page.keyboard.press("Escape");
      await expect(page.locator("[data-state]")).toHaveAttribute("data-state", "closed");
      await panel.evaluate((el) => el.getAnimations().forEach((a) => { a.pause(); a.currentTime = 750; }));
      await page.locator(".page-doc-overlay").evaluate((el) => el.getAnimations().forEach((a) => { a.pause(); a.currentTime = 750; }));
      await snap("sortie-mi-parcours");
    });
  }
});
