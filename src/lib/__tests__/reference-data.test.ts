import { describe, it, expect, beforeEach, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { ACCESSORIES, DEFAULT_LAYOUT_NAME, ensurePlatformSettings, ensureReferenceData } from "@/lib/reference-data";

const SMTP_ENV = {
  PLATFORM_SMTP_HOST: "smtp.github.example",
  PLATFORM_SMTP_PORT: "465",
  PLATFORM_SMTP_FROM: "noreply@badge.example",
  PLATFORM_SMTP_USER: "mailer",
  PLATFORM_SMTP_PASSWORD: "mot-de-passe-REPERE-42",
  PLATFORM_SMTP_SECURE: "true",
};

async function snapshot() {
  return {
    plans: await prisma.plan.findMany({ orderBy: { name: "asc" } }),
    reasons: await prisma.rejectionReason.findMany({ orderBy: { label: "asc" } }),
    layouts: await prisma.printSheetLayout.findMany({ orderBy: { name: "asc" } }),
    accessories: await prisma.printProduct.findMany({ where: { kind: "ACCESSORY" }, orderBy: { slug: "asc" } }),
  };
}

describe("ensurePlatformSettings", () => {
  beforeEach(async () => {
    await prisma.platformSettings.deleteMany();
  });

  it("cree la ligne avec le SMTP de l'environnement", async () => {
    expect(await ensurePlatformSettings(SMTP_ENV)).toBe("created");
    const s = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect(s).toMatchObject({
      smtpHost: "smtp.github.example",
      smtpPort: 465,
      smtpFrom: "noreply@badge.example",
      smtpUser: "mailer",
      smtpPassword: "mot-de-passe-REPERE-42",
      smtpSecure: true,
    });
  });

  it("sans PLATFORM_SMTP_HOST : ligne creee avec les valeurs par defaut, sans erreur", async () => {
    expect(await ensurePlatformSettings({})).toBe("created");
    const s = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect([s.smtpHost, s.smtpPort, s.smtpFrom]).toEqual(["", 587, "noreply@badge.local"]);
  });

  it("valeurs facultatives absentes : port, expediteur et identifiants par defaut", async () => {
    await ensurePlatformSettings({ PLATFORM_SMTP_HOST: "smtp.min.example" });
    const s = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect(s).toMatchObject({
      smtpHost: "smtp.min.example",
      smtpPort: 587,
      smtpFrom: "noreply@badge.local",
      smtpUser: "",
      smtpPassword: "",
      smtpSecure: false,
    });
  });

  it("ligne existante sans SMTP : recoit celui de l'environnement, le reste inchange", async () => {
    await prisma.platformSettings.create({
      data: { id: "singleton", recaptchaEnabled: true, recaptchaSiteKey: "site", badgeTemplateId: "tpl" },
    });
    expect(await ensurePlatformSettings(SMTP_ENV)).toBe("smtp-filled");
    const s = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect(s).toMatchObject({ smtpHost: "smtp.github.example", recaptchaEnabled: true, recaptchaSiteKey: "site", badgeTemplateId: "tpl" });
  });

  it("SMTP deja configure : jamais modifie", async () => {
    await prisma.platformSettings.create({ data: { id: "singleton", smtpHost: "smtp.interface.example", smtpPort: 25 } });
    expect(await ensurePlatformSettings(SMTP_ENV)).toBe("unchanged");
    const s = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect([s.smtpHost, s.smtpPort]).toEqual(["smtp.interface.example", 25]);
  });

  it("ligne existante sans SMTP et environnement sans SMTP : inchangee", async () => {
    await prisma.platformSettings.create({ data: { id: "singleton" } });
    expect(await ensurePlatformSettings({})).toBe("unchanged");
  });
});

describe("ensureReferenceData", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  it("tables vides : remplit plans, motifs, gabarit et accessoires", async () => {
    const report = await ensureReferenceData("empty-tables");

    expect(report).toEqual({ plans: 2, rejectionReasons: 13, layouts: 1, accessories: ACCESSORIES.length });
    expect(await prisma.plan.count({ where: { name: { in: ["free", "Standard"] } } })).toBe(2);
    expect(await prisma.printSheetLayout.count({ where: { name: DEFAULT_LAYOUT_NAME } })).toBe(1);
    const cordon = await prisma.printProduct.findUniqueOrThrow({
      where: { slug: "cordon-tour-de-cou" },
      include: { priceTiers: true, options: { include: { values: true } } },
    });
    expect(cordon.published).toBe(true);
    expect(cordon.priceTiers).toHaveLength(2);
    expect(cordon.options.map((o) => o.name).sort()).toEqual(["Couleur", "Logo", "Marquage"]);
    expect(cordon.options.find((o) => o.name === "Couleur")!.values).toHaveLength(5);
  });

  it("deuxieme passage : rien n'est cree ni modifie", async () => {
    await ensureReferenceData("empty-tables");
    const before = await snapshot();

    expect(await ensureReferenceData("empty-tables")).toEqual({ plans: 0, rejectionReasons: 0, layouts: 0, accessories: 0 });
    expect(await snapshot()).toEqual(before);
  });

  it("tables non vides : rien n'est ajoute ni modifie, meme si des elements de reference manquent", async () => {
    await prisma.plan.create({ data: { name: "Plan maison", maxEvents: 3, maxParticipantsPerEvent: 50 } });
    await prisma.rejectionReason.create({ data: { label: "Motif maison", scope: "BOTH", sortOrder: 1 } });
    await prisma.printSheetLayout.create({
      data: {
        name: "Gabarit maison",
        sheetWidth: 2100,
        sheetHeight: 2970,
        sheetOrientation: "PORTRAIT",
        marginTop: 0,
        marginRight: 0,
        marginBottom: 0,
        marginLeft: 0,
        gapHorizontal: 0,
        gapVertical: 0,
      },
    });
    await prisma.printProduct.create({
      data: { kind: "ACCESSORY", slug: "accessoire-maison", name: "Maison", category: "Divers", basePrice: 1, minQuantity: 1, leadTimeDays: 1 },
    });
    const before = await snapshot();

    expect(await ensureReferenceData("empty-tables")).toEqual({ plans: 0, rejectionReasons: 0, layouts: 0, accessories: 0 });
    expect(await snapshot()).toEqual(before);
  });

  it("element de reference supprime d'une table encore remplie : jamais recree", async () => {
    await ensureReferenceData("empty-tables");
    await prisma.plan.delete({ where: { name: "Standard" } });
    await prisma.printProduct.delete({ where: { slug: "pince-crocodile" } });

    await ensureReferenceData("empty-tables");

    expect(await prisma.plan.findUnique({ where: { name: "Standard" } })).toBeNull();
    expect(await prisma.printProduct.findUnique({ where: { slug: "pince-crocodile" } })).toBeNull();
  });

  it("missing-items : complete les elements absents sans modifier les presents", async () => {
    await prisma.plan.create({ data: { name: "Standard", maxEvents: 2, maxParticipantsPerEvent: 20, price: 999 } });
    await prisma.printSheetLayout.create({
      data: {
        name: DEFAULT_LAYOUT_NAME,
        sheetWidth: 1,
        sheetHeight: 1,
        sheetOrientation: "PORTRAIT",
        marginTop: 0,
        marginRight: 0,
        marginBottom: 0,
        marginLeft: 0,
        gapHorizontal: 0,
        gapVertical: 0,
      },
    });

    const report = await ensureReferenceData("missing-items");

    expect(report).toEqual({ plans: 1, rejectionReasons: 13, layouts: 0, accessories: ACCESSORIES.length });
    const standard = await prisma.plan.findUniqueOrThrow({ where: { name: "Standard" } });
    expect([standard.maxEvents, standard.price]).toEqual([2, 999]);
    expect((await prisma.printSheetLayout.findUniqueOrThrow({ where: { name: DEFAULT_LAYOUT_NAME } })).sheetWidth).toBe(1);

    await prisma.rejectionReason.deleteMany({ where: { label: "Inscription en doublon" } });
    expect((await ensureReferenceData("missing-items")).rejectionReasons).toBe(1);
  });

  it("n'affiche jamais une valeur de secret", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await prisma.platformSettings.deleteMany();
    await ensurePlatformSettings(SMTP_ENV);
    await ensureReferenceData("empty-tables");
    expect(JSON.stringify(log.mock.calls)).not.toContain("REPERE-42");
  });
});
