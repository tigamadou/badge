import { test, expect } from "@playwright/test";
import { cleanupE2ETestData, createTestEvent, createTestEventMember, disconnectDb } from "../helpers/db";
import { loginAndEnter } from "../helpers/nav";

// Caméra du scanner — /event/[eventId]/scan, avec la caméra simulée de Chromium
// (--use-fake-device-for-media-stream). La permission est accordée ou non par test.
test.use({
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
    // Diagnostic : console du navigateur et essai direct de getUserMedia, recopiés dans le log du test.
    page.on("console", (m) => console.log(`[navigateur ${m.type()}] ${m.text()}`));
    page.on("pageerror", (e) => console.log(`[navigateur pageerror] ${e.message}`));
    await loginAndEnter(page, operator, { kind: "event", id: eventId });
    await page.goto(`/event/${eventId}/scan`);
    console.log(
      `[getUserMedia direct] ${await page.evaluate(() =>
        navigator.mediaDevices.getUserMedia({ video: true }).then(
          (s) => {
            const t = s.getVideoTracks()[0];
            const r = `ok ${t?.label} ${JSON.stringify(t?.getSettings())}`;
            s.getTracks().forEach((x) => x.stop());
            return r;
          },
          (e: Error) => `${e.name}: ${e.message}`,
        ),
      )}`,
    );
    console.log(`[navigateur] ${await page.evaluate(() => navigator.userAgent)}`);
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
