import { hash } from "bcryptjs";
import { prisma } from "../../src/lib/prisma";
import { DEFAULT_PLAN_NAME } from "../../src/lib/subscription";
import { ensureReferenceData } from "../../src/lib/reference-data";
import { readBadgeEnv } from "../../src/lib/badge-env";
import { ensureSystemRoles } from "../../src/lib/permissions/db";
import { seedSuperAdmin } from "../../src/lib/seed-super-admin";
import { DEMO_PASSWORD, DEV_SUPER_ADMIN_EMAIL } from "./constants";
import { ensureBadgeTemplates } from "./badge-templates";

type Env = Record<string, string | undefined>;

// Cree le SUPER_ADMIN et retourne son identifiant (null si aucun n'existe).
// Dev : admin@badge.local, mot de passe de demo ; ailleurs : variables SEED_SUPER_ADMIN_*.
async function ensureSuperAdmin(env: Env): Promise<string | null> {
  if (readBadgeEnv(env) === "dev") {
    const platformRoleId = (await ensureSystemRoles(prisma)).SUPER_ADMIN;
    const passwordHash = await hash(DEMO_PASSWORD, 12);
    const user = await prisma.user.upsert({
      where: { email: DEV_SUPER_ADMIN_EMAIL },
      create: {
        email: DEV_SUPER_ADMIN_EMAIL,
        password: passwordHash,
        name: "Super Admin",
        isStaff: true,
        staffRole: "SUPER_ADMIN",
        platformRoleId,
        emailVerifiedAt: new Date(),
      },
      update: {
        password: passwordHash,
        isStaff: true,
        staffRole: "SUPER_ADMIN",
        platformRoleId,
        archived: false,
        archivedAt: null,
        emailVerifiedAt: new Date(),
      },
    });
    return user.id;
  }
  const result = await seedSuperAdmin(env);
  if (result.status === "created") console.log(`SUPER_ADMIN cree : ${result.email}`);
  else if (result.status === "exists") console.log("SUPER_ADMIN deja present, rien a faire");
  else console.warn(`Seed SUPER_ADMIN ignore : ${result.reason}`);
  const admin = await prisma.user.findFirst({
    where: { isStaff: true, archived: false, OR: [{ platformRole: { systemKey: "SUPER_ADMIN" } }, { staffRole: "SUPER_ADMIN" }] },
    select: { id: true },
  });
  return admin?.id ?? null;
}

export async function runMinimalSeed(env: Env = process.env): Promise<void> {
  // 0. Roles systeme (prealable au SUPER_ADMIN et aux rattachements)
  await ensureSystemRoles(prisma);
  // 1. PlatformSettings
  // Le SMTP est reecrit a chaque seed : les tests e2e et les essais manuels
  // dans l'UI plateforme peuvent l'avoir pointe ailleurs que sur mailpit.
  const platformSmtp = {
    smtpHost: process.env.PLATFORM_SMTP_HOST || "mailpit",
    smtpPort: parseInt(process.env.PLATFORM_SMTP_PORT || "1025", 10),
    smtpFrom: process.env.PLATFORM_SMTP_FROM || "noreply@badge.local",
    smtpUser: process.env.PLATFORM_SMTP_USER || "",
    smtpPassword: process.env.PLATFORM_SMTP_PASSWORD || "",
    smtpSecure: process.env.PLATFORM_SMTP_SECURE === "true",
  };
  await prisma.platformSettings.upsert({
    where: { id: "singleton" },
    create: {
      id: "singleton",
      ...platformSmtp,
      recaptchaEnabled: false,
      recaptchaSiteKey: "",
      recaptchaSecretKey: "",
      badgeTemplateId: "default-v1",
    },
    update: platformSmtp,
  });

  // 1b. Donnees de reference (spec 42) : en dev, chaque element absent est cree, les presents ne
  // sont pas modifies. Le plan par defaut s'appelait « Gratuit » : on le renomme d'abord
  // (abonnements conserves) plutot que d'en creer un second, sauf si le nouveau nom existe deja.
  if (!(await prisma.plan.findUnique({ where: { name: DEFAULT_PLAN_NAME } }))) {
    await prisma.plan.updateMany({ where: { name: "Gratuit" }, data: { name: DEFAULT_PLAN_NAME } });
  }
  await ensureReferenceData("missing-items");
  // Prix de demo pour un Standard existant sans prix (ne touche pas un prix ajuste par le staff).
  await prisma.plan.updateMany({ where: { name: "Standard", price: null }, data: { price: 15000 } });

  // 2. SUPER_ADMIN, puis templates de badge livres avec l'application (v4 plan 12).
  const superAdminId = await ensureSuperAdmin(env);
  await ensureBadgeTemplates(superAdminId ?? "seed");
}
