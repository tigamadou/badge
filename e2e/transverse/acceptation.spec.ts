import { test, expect } from "@playwright/test";
import {
  cleanupE2ETestData,
  createTestEvent,
  createTestOrgMember,
  createTestOrgWithOwner,
  createTestRegistration,
  createTestUser,
  disconnectDb,
  getDb,
} from "../helpers/db";
import { loginAs, loginAsStaff } from "../helpers/auth";
import { expectLastActivity } from "../helpers/audit";
import { cleanupLegal, expectNoHorizontalScroll, expectUsable, seedAcceptance, seedLegalVersion } from "./acceptation-helpers";

// Acceptation des conditions : garde des layouts /account, /org et /event, écran /conditions/accepter, bandeaux.
// Chaque test sème ses versions et les retire ensuite : une CGU en vigueur non acceptée bloquerait les autres specs.
test.describe("Transverse — Acceptation des conditions", () => {
  test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.7" } });

  test.afterEach(async () => {
    await cleanupE2ETestData();
    await cleanupLegal();
  });
  test.afterAll(async () => {
    await disconnectDb();
  });

  const participant = (scope: string) => createTestUser({ scope, verified: true, profile: true });

  test("CGU majeure non acceptée : redirection, acceptation avec preuve, retour sur la page", async ({ page }) => {
    const user = await participant("acc-terms");
    const terms = await seedLegalVersion({ key: "terms", offset: 1 });
    await loginAs(page, user);

    await page.goto("/account");
    await expect(page).toHaveURL(/\/conditions\/accepter\?retour=%2Faccount$/);
    await expect(page.getByRole("heading", { name: "Conditions à accepter" })).toBeVisible();

    const submit = page.getByRole("button", { name: "Accepter et continuer" });
    await expect(submit).toBeDisabled();
    await page.getByLabel(/j'ai lu et j'accepte les conditions générales/i).check();
    await expect(submit).toBeEnabled();
    await submit.click();

    await expect(page).toHaveURL(/\/account$/);
    const row = await getDb().legalAcceptance.findFirstOrThrow({ where: { userId: user.id, versionId: terms.id } });
    expect(row.renderedTextHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.ipAddress).toBe("203.0.113.7");
    expect(row.userAgent).toBeTruthy();
    await expectLastActivity({ type: "LEGAL_TERMS_ACCEPTED", userId: user.id });
  });

  test("Propriétaire de deux organisations : une case par organisation, l'autre propriétaire n'a plus rien à accepter", async ({ page }) => {
    const a = await createTestOrgWithOwner({ scope: "acc-own-a" });
    const b = await createTestOrgWithOwner({ scope: "acc-own-b" });
    await getDb().orgMembership.create({ data: { userId: a.owner.id, orgId: b.orgId, role: "OWNER" } });
    const coOwner = await createTestOrgMember({ scope: "acc-own-co", orgId: a.orgId, role: "OWNER" });
    const terms = await seedLegalVersion({ key: "terms", offset: 1 });
    const service = await seedLegalVersion({ key: "service-terms", offset: 1 });
    await seedAcceptance({ userId: coOwner.id, versionId: terms.id });

    await loginAs(page, a.owner);
    await page.goto(`/org/${a.orgId}`);
    await expect(page).toHaveURL(/\/conditions\/accepter\?retour=/);
    const boxes = page.getByRole("checkbox");
    await expect(boxes).toHaveCount(3);
    for (let i = 0; i < 3; i++) await boxes.nth(i).check();
    await page.getByRole("button", { name: "Accepter et continuer" }).click();
    await expect(page).toHaveURL(new RegExp(`/org/${a.orgId}`));
    expect(await getDb().legalAcceptance.count({ where: { versionId: service.id } })).toBe(2);

    await page.context().clearCookies();
    await loginAs(page, coOwner);
    await page.goto(`/org/${a.orgId}`);
    await expect(page).toHaveURL(new RegExp(`/org/${a.orgId}`));
    await expect(page.getByRole("heading", { name: "Conditions à accepter" })).toHaveCount(0);
  });

  test("Membre non propriétaire : pas de redirection, bandeau dans l'organisation", async ({ page }) => {
    const { orgId } = await createTestOrgWithOwner({ scope: "acc-wait" });
    const member = await createTestOrgMember({ scope: "acc-wait-m", orgId, role: "MANAGER" });
    await seedLegalVersion({ key: "service-terms", offset: 1 });
    await loginAs(page, member);
    await page.goto(`/org/${orgId}`);
    await expect(page).toHaveURL(new RegExp(`/org/${orgId}`));
    await expect(page.getByRole("status").filter({ hasText: /acceptées par un propriétaire de E2E Org acc-wait/ })).toBeVisible();
  });

  test("Version à venir : bandeau masquable pour la session, jamais bloquant", async ({ page }) => {
    const user = await participant("acc-upcoming");
    const current = await seedLegalVersion({ key: "terms", offset: 1 });
    await seedAcceptance({ userId: user.id, versionId: current.id });
    await seedLegalVersion({ key: "terms", offset: 2, effectiveInDays: 10 });
    await loginAs(page, user);

    await page.goto("/account");
    await expect(page).toHaveURL(/\/account$/);
    const banner = page.getByRole("status").filter({ hasText: "Les CGU changent le" });
    await expect(banner).toBeVisible();
    await expect(banner.getByRole("link", { name: "Consulter et accepter" })).toHaveAttribute(
      "href",
      "/conditions/accepter?retour=%2Faccount",
    );
    await banner.getByRole("button", { name: "Masquer ce message" }).click();
    await expect(banner).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading").first()).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Les CGU changent le" })).toHaveCount(0);
  });

  test("Correction mineure après acceptation : rien n'est redemandé", async ({ page }) => {
    const user = await participant("acc-minor");
    const major = await seedLegalVersion({ key: "terms", offset: 1 });
    await seedAcceptance({ userId: user.id, versionId: major.id });
    await seedLegalVersion({ key: "terms", offset: 2, change: "MINOR" });
    await loginAs(page, user);
    await page.goto("/account");
    await expect(page).toHaveURL(/\/account$/);
  });

  test("Jamais bloquant : page publique d'un évènement, vérification d'un badge, route API", async ({ page }) => {
    const user = await participant("acc-open");
    await seedLegalVersion({ key: "terms", offset: 1 });
    const { eventId, eventSlug, categoryId } = await createTestEvent({ scope: "acc-open" });
    const { id: regId } = await createTestRegistration({ userId: user.id, eventId, categoryId, status: "APPROVED" });
    await getDb().registration.update({ where: { id: regId }, data: { badgePrinted: true, badgePrintedAt: new Date() } });
    await loginAs(page, user);

    await page.goto(`/e/${eventSlug}`);
    await expect(page).toHaveURL(new RegExp(`/e/${eventSlug}`));
    await expect(page.getByText("Salon E2E").first()).toBeVisible();

    await page.goto(`/verify/${regId}`);
    await expect(page).toHaveURL(new RegExp(`/verify/${regId}`));
    await expect(page.getByText(/badge valide/i)).toBeVisible();

    await page.goto(`/api/public/verify/${regId}`);
    await expect(page).toHaveURL(new RegExp(`/api/public/verify/${regId}`));
  });

  test("Retour hostile : retombe sur /select ; sans session : connexion", async ({ page }) => {
    const user = await participant("acc-hostile");
    await seedLegalVersion({ key: "terms", offset: 1 });

    await page.goto("/conditions/accepter");
    await expect(page).toHaveURL(/\/login\?callbackUrl=/);

    await loginAs(page, user);
    await page.goto("/conditions/accepter?retour=%2F%2Fevil.com");
    await page.getByLabel(/j'ai lu et j'accepte/i).check();
    await page.getByRole("button", { name: "Accepter et continuer" }).click();
    await expect(page).toHaveURL(/\/(select|account)$/);
    expect(new URL(page.url()).hostname).not.toContain("evil");
  });

  test("Staff plateforme : exempté, aucun écran ni bandeau", async ({ page }) => {
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "acc-staff" });
    await seedLegalVersion({ key: "terms", offset: 1 });
    await seedLegalVersion({ key: "terms", offset: 2, effectiveInDays: 10 });
    await page.goto("/platform");
    await expect(page).toHaveURL(/\/platform/);
    await expect(page.getByRole("status").filter({ hasText: "Les CGU changent" })).toHaveCount(0);
    await page.goto("/conditions/accepter");
    await expect(page).not.toHaveURL(/\/conditions\//);
  });

  test("Écran : déconnexion et lien de fermeture de compte", async ({ page }) => {
    const user = await participant("acc-links");
    await seedLegalVersion({ key: "terms", offset: 1 });
    const prisma = getDb();
    const before = await prisma.platformSettings.findUnique({ where: { id: "singleton" } });
    await prisma.platformSettings.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", donneesContactEmail: "donnees@exemple.test" },
      update: { donneesContactEmail: "donnees@exemple.test" },
    });
    try {
      await loginAs(page, user);
      await page.goto("/conditions/accepter");
      await expect(page.getByRole("button", { name: "Se déconnecter" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Demander la fermeture de mon compte" })).toHaveAttribute(
        "href",
        /^mailto:donnees@exemple\.test\?subject=/,
      );
    } finally {
      await prisma.platformSettings.update({
        where: { id: "singleton" },
        data: { donneesContactEmail: before?.donneesContactEmail ?? "" },
      });
    }
  });

  test("Texte non résoluble : document momentanément indisponible, sans formulaire", async ({ page }) => {
    const user = await participant("acc-unavailable");
    await seedLegalVersion({ key: "terms", offset: 1, body: "Texte {{variable.inconnue}}" });
    await loginAs(page, user);
    await page.goto("/conditions/accepter");
    await expect(page.getByRole("heading", { name: "Document momentanément indisponible" })).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Se déconnecter" })).toBeVisible();
  });

  test("Écran et bandeau : pas de débordement à 360, 1024 et 1280 px, formulaire utilisable", async ({ page }, testInfo) => {
    const user = await participant("acc-viewports");
    await seedLegalVersion({ key: "terms", offset: 1 });
    await loginAs(page, user);

    for (const width of [360, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/conditions/accepter");
      await expect(page.getByRole("heading", { name: "Conditions à accepter" })).toBeVisible();
      await expectNoHorizontalScroll(page);
      await expectUsable(page.getByLabel(/j'ai lu et j'accepte les conditions générales/i), width);
      await expectUsable(page.getByRole("button", { name: "Accepter et continuer" }), width, false);
      await expectNoHorizontalScroll(page);
      await testInfo.attach(`ecran-${width}`, { body: await page.screenshot(), contentType: "image/png" });
    }

    // Bandeau : l'utilisateur accepte la version en vigueur, une version à venir est annoncée.
    const current = await getDb().legalDocumentVersion.findFirstOrThrow({ where: { number: 9001 } });
    await seedAcceptance({ userId: user.id, versionId: current.id });
    await seedLegalVersion({ key: "terms", offset: 2, effectiveInDays: 10 });
    for (const width of [360, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/account");
      const banner = page.getByRole("status").filter({ hasText: "Les CGU changent le" });
      await expect(banner).toBeVisible();
      await expectNoHorizontalScroll(page);
      await expectUsable(banner.getByRole("link", { name: "Consulter et accepter" }), width);
      await expectUsable(banner.getByRole("button", { name: "Masquer ce message" }), width);
      await testInfo.attach(`bandeau-${width}`, { body: await page.screenshot(), contentType: "image/png" });
    }
  });
});
