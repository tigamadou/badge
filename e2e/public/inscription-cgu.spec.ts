import { test, expect, type Page } from "@playwright/test";
import {
  cleanupE2ETestData,
  createTestOrgMember,
  createTestOrgWithOwner,
  createTestStaff,
  createTestUser,
  disconnectDb,
  getDb,
} from "../helpers/db";
import { seedLegalVersion } from "../transverse/acceptation-helpers";
import { acceptTermsOnRegister, cleanupInscriptionLegal, seedInscriptionTerms } from "../helpers/inscription-cgu";
import { expectNoHorizontalScroll, expectUsable } from "../transverse/acceptation-helpers";

const VIEWPORTS = [360, 1024, 1280];
const CGU_BOX = /j'accepte les cgu/i;

// L'ensemble des cases se lit sur un jeton posé en clair (cf. setup-password.spec.ts).
async function inviteToken(userId: string): Promise<string> {
  const token = `e2e-invite-cgu-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  await getDb().user.update({
    where: { id: userId },
    data: { inviteToken: token, inviteTokenExpiry: new Date(Date.now() + 3600_000) },
  });
  return token;
}

async function fillRegister(page: Page, email: string) {
  await page.goto("/register");
  await page.getByLabel("Nom complet").fill("Awa Diallo");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel(/^Mot de passe \(min/i).fill("Test1234!");
  await page.getByLabel("Confirmer le mot de passe").fill("Test1234!");
}

test.describe("Inscription : acceptation des CGU et des conditions de service", () => {
  let termsId: string;
  let serviceId: string;

  test.beforeAll(async () => {
    ({ termsId, serviceId } = await seedInscriptionTerms());
  });

  test.afterAll(async () => {
    await cleanupE2ETestData();
    await cleanupInscriptionLegal();
    await disconnectDb();
  });

  test("/register sans la case : message sous la case, aucune requête", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/auth/register") && r.method() === "POST") requests.push(r.url());
    });
    await fillRegister(page, `e2e-cgu-none-${Date.now()}@e2e.local`);
    await page.getByRole("button", { name: /créer mon compte/i }).click();
    await expect(page.getByText("Vous devez accepter les CGU pour créer un compte.")).toBeVisible();
    expect(requests).toEqual([]);
  });

  test("/register avec la case : compte créé et preuve en base", async ({ page }) => {
    const email = `e2e-cgu-ok-${Date.now()}@e2e.local`;
    await fillRegister(page, email);
    await acceptTermsOnRegister(page);
    await page.getByRole("button", { name: /créer mon compte/i }).click();
    await expect(page.getByText(/compte créé/i)).toBeVisible();

    const user = await getDb().user.findUniqueOrThrow({ where: { email } });
    const rows = await getDb().legalAcceptance.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ versionId: termsId, orgId: null, scopeKey: "" });
  });

  test("/register avec des réglages légaux vides : message 503, aucun compte créé", async ({ page }) => {
    const db = getDb();
    const email = `e2e-cgu-503-${Date.now()}@e2e.local`;
    const before = await db.platformSettings.findUnique({ where: { id: "singleton" }, select: { editeurDenomination: true } });
    const variable = await seedLegalVersion({
      key: "terms",
      offset: 3,
      change: "MAJOR",
      body: "## Texte E2E\n\nÉditeur : {{editeur.denomination}}.",
    });
    await db.platformSettings.upsert({
      where: { id: "singleton" },
      update: { editeurDenomination: "" },
      create: { id: "singleton", editeurDenomination: "" },
    });
    try {
      await fillRegister(page, email);
      await acceptTermsOnRegister(page);
      await page.getByRole("button", { name: /créer mon compte/i }).click();
      await expect(page.getByText(/les informations légales de la plateforme ne sont pas renseignées/i)).toBeVisible();
      expect(await db.user.findUnique({ where: { email } })).toBeNull();
    } finally {
      await db.legalAcceptance.deleteMany({ where: { versionId: variable.id } });
      await db.legalDocumentVersion.delete({ where: { id: variable.id } });
      if (before) await db.platformSettings.update({ where: { id: "singleton" }, data: before });
    }
  });

  test("l'API directe sans acceptTerms renvoie 422", async ({ request }) => {
    const res = await request.post("/api/auth/register", {
      data: { email: `e2e-cgu-api-${Date.now()}@e2e.local`, password: "Test1234!", name: "Api" },
    });
    expect(res.status()).toBe(422);
    expect((await res.json()).code).toBe("ACCEPTANCE_REQUIRED");
  });

  test("le lien CGU s'ouvre dans un nouvel onglet sans perdre la saisie", async ({ page, context }) => {
    await fillRegister(page, "e2e-cgu-link@e2e.local");
    const [popup] = await Promise.all([
      context.waitForEvent("page"),
      page.getByRole("link", { name: "CGU" }).click(),
    ]);
    await popup.waitForLoadState();
    expect(new URL(popup.url()).pathname).toBe("/cgu");
    await popup.close();
    await expect(page.getByLabel("Email")).toHaveValue("e2e-cgu-link@e2e.local");
  });

  test("/setup-password d'un membre simple : une seule case", async ({ page }) => {
    const { orgId } = await createTestOrgWithOwner({ scope: "cgu-member" });
    const member = await createTestOrgMember({ scope: "cgu-member-invited", orgId, role: "AGENT" });
    const token = await inviteToken(member.id);

    await page.goto(`/setup-password?token=${encodeURIComponent(token)}`);
    await expect(page.getByRole("checkbox")).toHaveCount(1);
    await expect(page.getByRole("checkbox", { name: CGU_BOX })).toBeVisible();
  });

  test("/setup-password d'un propriétaire de deux organisations : trois cases, erreur tant qu'il en manque", async ({ page }) => {
    const first = await createTestOrgWithOwner({ scope: "cgu-owner-a" });
    const second = await createTestOrgWithOwner({ scope: "cgu-owner-b" });
    const owner = await createTestUser({ scope: "cgu-owner-invited", verified: false });
    await getDb().orgMembership.createMany({
      data: [
        { userId: owner.id, orgId: first.orgId, role: "OWNER" },
        { userId: owner.id, orgId: second.orgId, role: "OWNER" },
      ],
    });
    const token = await inviteToken(owner.id);

    await page.goto(`/setup-password?token=${encodeURIComponent(token)}`);
    await expect(page.getByRole("checkbox")).toHaveCount(3);
    await page.getByLabel("Nouveau mot de passe").fill("InvitePass1234!");
    await page.getByLabel("Confirmer le mot de passe").fill("InvitePass1234!");
    await acceptTermsOnRegister(page);
    await page.getByRole("checkbox", { name: /conditions de service pour E2E Org cgu-owner-a/ }).check();

    await page.getByRole("button", { name: /activer mon compte/i }).click();
    await expect(page.getByText(/conditions de service pour E2E Org cgu-owner-b/).last()).toBeVisible();
    await expect(page).toHaveURL(/\/setup-password/);
    expect((await getDb().user.findUniqueOrThrow({ where: { id: owner.id } })).inviteToken).toBe(token);

    await page.getByRole("checkbox", { name: /conditions de service pour E2E Org cgu-owner-b/ }).check();
    await page.getByRole("button", { name: /activer mon compte/i }).click();
    await page.waitForURL(/\/login/, { timeout: 10_000 });

    const rows = await getDb().legalAcceptance.findMany({ where: { userId: owner.id } });
    expect(rows.map((r) => `${r.versionId}:${r.scopeKey}`).sort()).toEqual(
      [`${termsId}:`, `${serviceId}:${first.orgId}`, `${serviceId}:${second.orgId}`].sort(),
    );
  });

  test("/setup-password d'un staff invité : aucune case", async ({ page }) => {
    const staff = await createTestStaff({ scope: "cgu-staff", role: "STAFF_ADMIN" });
    const token = await inviteToken(staff.id);
    await page.goto(`/setup-password?token=${encodeURIComponent(token)}`);
    await expect(page.getByLabel("Nouveau mot de passe")).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
  });

  for (const width of VIEWPORTS) {
    test(`écrans à ${width} px : cases lisibles, sans débordement`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 800 });
      await fillRegister(page, `e2e-cgu-vp-${width}@e2e.local`);
      const box = page.getByRole("checkbox", { name: CGU_BOX });
      await expectUsable(box, width);
      await page.getByRole("button", { name: /créer mon compte/i }).click();
      await expect(page.getByRole("alert").filter({ hasText: "CGU" })).toBeVisible();
      await expectNoHorizontalScroll(page);
      await page.screenshot({ path: testInfo.outputPath(`register-${width}.png`), fullPage: true });

      const a = await createTestOrgWithOwner({ scope: `cgu-vp-a-${width}` });
      const b = await createTestOrgWithOwner({ scope: `cgu-vp-b-${width}` });
      const owner = await createTestUser({ scope: `cgu-vp-${width}`, verified: false });
      await getDb().orgMembership.createMany({
        data: [
          { userId: owner.id, orgId: a.orgId, role: "OWNER" },
          { userId: owner.id, orgId: b.orgId, role: "OWNER" },
        ],
      });
      await page.goto(`/setup-password?token=${encodeURIComponent(await inviteToken(owner.id))}`);
      await page.getByLabel("Nouveau mot de passe").fill("InvitePass1234!");
      await page.getByLabel("Confirmer le mot de passe").fill("InvitePass1234!");
      await page.getByRole("button", { name: /activer mon compte/i }).click();
      await expect(page.locator("p[role=alert]")).toHaveCount(3);
      for (const c of await page.getByRole("checkbox").all()) await expectUsable(c, width);
      await expectNoHorizontalScroll(page);
      await page.screenshot({ path: testInfo.outputPath(`setup-${width}.png`), fullPage: true });
    });
  }
});
