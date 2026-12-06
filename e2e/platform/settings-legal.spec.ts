import { test, expect } from "@playwright/test";
import { cleanupE2ETestData, disconnectDb, getDb } from "../helpers/db";
import { loginAsStaff } from "../helpers/auth";
import { expectLastActivity } from "../helpers/audit";
import { expectNoHorizontalOverflow } from "../helpers/pagination";

test.describe.configure({ mode: "serial", retries: 0, timeout: 120_000 });

const COLUMNS = [
  "editeurDenomination", "editeurForme", "editeurCapital", "editeurRccm", "editeurIfu", "editeurAdresse",
  "editeurDirecteurPublication", "hebergeurNom", "hebergeurAdresse", "hebergeurPays", "donneesContactEmail",
  "donneesApdpReference", "contactEmail", "contactSupportEmail", "contactTelephone", "contactAdresse", "contactHoraires",
] as const;
const select = Object.fromEntries(COLUMNS.map((c) => [c, true]));

test.describe("Platform — Informations légales", () => {
  let snapshot: Record<string, string> | null = null;
  let versionId: string | null = null;

  test.beforeAll(async () => {
    snapshot = (await getDb().platformSettings.findUnique({ where: { id: "singleton" }, select })) as Record<string, string> | null;
  });

  test.afterAll(async () => {
    if (versionId) await getDb().legalDocumentVersion.deleteMany({ where: { id: versionId } });
    const data = snapshot ?? Object.fromEntries(COLUMNS.map((c) => [c, ""]));
    await getDb().platformSettings.upsert({ where: { id: "singleton" }, update: data, create: { id: "singleton", ...data } });
    await cleanupE2ETestData();
    await disconnectDb();
  });

  test("le super-admin enregistre, l'audit est écrit, e-mail invalide refusé", async ({ page }) => {
    const admin = await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "legal-save" });
    await page.goto("/platform/settings?tab=legal");
    await expect(page.getByRole("tab", { name: "Informations légales" }).or(page.getByRole("link", { name: "Informations légales" })).first()).toBeVisible();

    await page.getByLabel("Dénomination sociale").fill("E2E Société fictive");
    await page.getByLabel("E-mail de contact").fill("pas-un-email");
    await expect(page.getByText("Adresse e-mail invalide.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Enregistrer" })).toBeDisabled();

    await page.getByLabel("E-mail de contact").fill("contact@e2e-fictif.test");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Informations enregistrées.")).toBeVisible();
    await expectLastActivity({ type: "PLATFORM_LEGAL_SETTINGS_UPDATED", userId: admin.id });

    await page.reload();
    await expect(page.getByLabel("Dénomination sociale")).toHaveValue("E2E Société fictive");
    await expect(page.getByLabel("E-mail de contact")).toHaveValue("contact@e2e-fictif.test");
  });

  test("vider un champ cité par une version en vigueur : refus 409 et valeur conservée", async ({ page }) => {
    await loginAsStaff(page, { role: "SUPER_ADMIN", scope: "legal-409" });
    const last = await getDb().legalDocumentVersion.aggregate({ where: { documentKey: "legal-notice" }, _max: { number: true } });
    const version = await getDb().legalDocumentVersion.create({
      data: {
        documentKey: "legal-notice",
        number: (last._max.number ?? 0) + 1,
        body: "Éditeur : {{editeur.denomination}}",
        change: "MAJOR",
        effectiveAt: new Date(Date.now() - 60_000),
      },
    });
    versionId = version.id;

    await page.goto("/platform/settings?tab=legal");
    await page.getByLabel("Dénomination sociale").fill("");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText(/Ce champ est utilisé par : .*Mentions légales \(en vigueur\)/)).toBeVisible();
    const row = await getDb().platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect(row.editeurDenomination).toBe("E2E Société fictive");
  });

  test("sans le droit de modification, l'onglet est en lecture seule", async ({ page }) => {
    await loginAsStaff(page, { role: "STAFF_ADMIN", scope: "legal-ro" });
    await page.goto("/platform/settings?tab=legal");
    await expect(page.getByText("Lecture seule : vous n'avez pas le droit de modifier ces informations.")).toBeVisible();
    await expect(page.getByLabel("Dénomination sociale")).toBeDisabled();
  });

  for (const width of [360, 1024, 1280]) {
    test(`pas de débordement horizontal à ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await loginAsStaff(page, { role: "SUPER_ADMIN", scope: `legal-vp-${width}` });
      await page.goto("/platform/settings?tab=legal");
      await expect(page.getByLabel("Dénomination sociale")).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });
  }
});
