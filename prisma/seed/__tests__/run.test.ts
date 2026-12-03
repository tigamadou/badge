import { describe, it, expect, beforeEach, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { BadgeEnvError } from "@/lib/badge-env";
import * as minimal from "../minimal";
import * as demo from "../demo";
import { runSeed } from "../run";

describe("runSeed", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it.each([
    ["prod", { BADGE_ENV: "prod" }],
    ["vide", {}],
  ])("mode demo refuse avant toute ecriture, seed minimal compris (%s)", async (_label, env) => {
    await prisma.platformSettings.deleteMany();
    await prisma.platformSettings.create({ data: { id: "singleton", smtpHost: "smtp.reel.example" } });
    const minimalSpy = vi.spyOn(minimal, "runMinimalSeed");
    const demoSpy = vi.spyOn(demo, "runDemoSeed");

    await expect(runSeed("demo", env)).rejects.toBeInstanceOf(BadgeEnvError);

    expect(minimalSpy).not.toHaveBeenCalled();
    expect(demoSpy).not.toHaveBeenCalled();
    const settings = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect(settings.smtpHost).toBe("smtp.reel.example");
  });

  it("refuse un mode inconnu", async () => {
    await expect(runSeed("bizarre", { BADGE_ENV: "dev" })).rejects.toThrow("SEED_MODE inconnu");
  });
});

describe("runSeed reference (service init, prod et preprod)", () => {
  const ENV = {
    BADGE_ENV: "prod",
    SEED_SUPER_ADMIN_EMAIL: "root@badge.test",
    SEED_SUPER_ADMIN_PASSWORD: "secret123",
    PLATFORM_SMTP_HOST: "smtp.github.example",
  };

  beforeEach(async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    await prisma.platformSettings.deleteMany();
    await prisma.installedBadgeTemplate.deleteMany();
  });

  async function state() {
    return {
      settings: await prisma.platformSettings.findUnique({ where: { id: "singleton" } }),
      users: await prisma.user.findMany({ orderBy: { email: "asc" } }),
      plans: await prisma.plan.findMany({ orderBy: { name: "asc" } }),
      reasons: await prisma.rejectionReason.count(),
      layouts: await prisma.printSheetLayout.findMany(),
      accessories: await prisma.printProduct.findMany({ orderBy: { slug: "asc" } }),
      templates: await prisma.installedBadgeTemplate.findMany({ orderBy: { id: "asc" } }),
    };
  }

  it("base vide : roles, SUPER_ADMIN, reglages, donnees et templates de reference", async () => {
    await runSeed("reference", ENV);

    const s = await state();
    expect(s.settings?.smtpHost).toBe("smtp.github.example");
    expect(s.users.map((u) => u.email)).toEqual(["root@badge.test"]);
    expect(await prisma.role.count({ where: { systemKey: { not: null } } })).toBe(14);
    expect(s.plans).toHaveLength(2);
    expect(s.reasons).toBe(13);
    expect(s.layouts).toHaveLength(1);
    expect(s.accessories).toHaveLength(5);
    expect(s.templates.length).toBeGreaterThan(0);
    expect(s.templates.some((t) => t.id === s.settings!.badgeTemplateId)).toBe(true);
    expect(await prisma.organization.count()).toBe(0);
  });

  it("relance : rien n'est cree ni modifie", async () => {
    await runSeed("reference", ENV);
    const before = await state();

    await runSeed("reference", ENV);

    expect(await state()).toEqual(before);
  });

  it("base deja remplie et modifiee depuis l'interface : rien n'est touche", async () => {
    await runSeed("reference", ENV);
    await prisma.platformSettings.update({ where: { id: "singleton" }, data: { smtpHost: "smtp.interface.example" } });
    await prisma.plan.delete({ where: { name: "Standard" } });
    const before = await state();

    await runSeed("reference", { ...ENV, PLATFORM_SMTP_HOST: "smtp.autre.example" });

    expect(await state()).toEqual(before);
  });

  it("sans SUPER_ADMIN ni variables : donnees de reference posees quand meme", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await runSeed("reference", { BADGE_ENV: "prod" });

    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.plan.count()).toBe(2);
    expect(await prisma.installedBadgeTemplate.count()).toBeGreaterThan(0);
  });
});
