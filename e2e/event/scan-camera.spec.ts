import { test, expect } from "@playwright/test";
import { cleanupE2ETestData, createTestEvent, createTestEventMember, disconnectDb } from "../helpers/db";
import { loginAndEnter } from "../helpers/nav";

// Caméra du scanner — /event/[eventId]/scan, avec la caméra simulée de Chromium
// (--use-fake-device-for-media-stream). La permission est accordée ou non par test.
// Hors conteneur (CI), le Chromium complet (`channel: "chromium"`) : le chromium-headless-shell
// utilisé par défaut ne gère pas la capture (getUserMedia rejette en NotSupportedError).
test.use({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {} : { channel: "chromium" }),
  launchOptions: {
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-fake-device-for-media-stream"],
  },
});

test.describe("Event — Scanner, caméra", () => {
  test.afterAll(async () => {
    await cleanupE2ETestData();
    await disconnectDb();
  });

  async function openScanner(page: import("@playwright/test").Page, scope: string) {
    const { orgId, eventId } = await createTestEvent({ scope });
    const operator = await createTestEventMember({ scope, orgId, eventId, role: "OPERATOR" });
    await loginAndEnter(page, operator, { kind: "event", id: eventId });
    await page.goto(`/event/${eventId}/scan`);
  }

  test("Permission accordée : la caméra démarre seule et affiche le flux", async ({ page, context }) => {
    await context.grantPermissions(["camera"]);
    await openScanner(page, "scan-cam-ok");

    await expect(page.getByText("En direct")).toBeVisible();
    const video = page.locator("#qr-scanner-container video");
    await expect(video).toBeVisible();
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
    await expect(page.getByRole("button", { name: /request camera permissions/i })).toHaveCount(0);

    // Saisie manuelle puis retour : la caméra redémarre.
    await page.getByRole("button", { name: /saisie manuelle/i }).click();
    await expect(video).toHaveCount(0);
    await page.getByRole("button", { name: /activer la caméra/i }).click();
    await expect(page.getByText("En direct")).toBeVisible();
  });

  test("Permission refusée : message lisible et « Réessayer »", async ({ page }) => {
    await openScanner(page, "scan-cam-denied");

    await expect(page.getByRole("alert").getByText("Accès à la caméra refusé.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();
  });
});
