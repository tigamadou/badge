import { assertDemoSeedAllowed } from "../../src/lib/badge-env";
import { seedSuperAdmin } from "../../src/lib/seed-super-admin";
import { runMinimalSeed } from "./minimal";
import { runDemoSeed } from "./demo";
import { ensureBadgeTemplates } from "./badge-templates";
import { prisma } from "../../src/lib/prisma";
import { ensureSystemRoles } from "../../src/lib/permissions/db";
import { ensurePlatformSettings, ensureReferenceData } from "../../src/lib/reference-data";

export async function runSeed(mode: string, env: Record<string, string | undefined> = process.env): Promise<void> {
  if (mode === "super-admin") {
    const result = await seedSuperAdmin();
    if (result.status === "created") console.log(`SUPER_ADMIN cree : ${result.email}`);
    else if (result.status === "exists") console.log("SUPER_ADMIN deja present, rien a faire");
    else console.warn(`Seed SUPER_ADMIN ignore : ${result.reason}`);
    return;
  }

  // Prod et preprod (service compose `init`, spec 42) : donnees de reference remplies seulement
  // la ou elles sont vides, jamais modifiees ; SUPER_ADMIN initial si absent.
  if (mode === "reference") {
    await ensureSystemRoles(prisma);
    const settings = await ensurePlatformSettings(env);
    console.log(`Reglages de la plateforme : ${settings}`);
    const superAdmin = await seedSuperAdmin(env);
    if (superAdmin.status === "created") console.log(`SUPER_ADMIN cree : ${superAdmin.email}`);
    else if (superAdmin.status === "exists") console.log("SUPER_ADMIN deja present, rien a faire");
    else console.warn(`Seed SUPER_ADMIN ignore : ${superAdmin.reason}`);
    await ensureReferenceData("empty-tables");
    const admin = await prisma.user.findFirst({
      where: { isStaff: true, archived: false, platformRole: { systemKey: "SUPER_ADMIN" } },
      select: { id: true },
    });
    await ensureBadgeTemplates(admin?.id ?? "seed");
    return;
  }

  if (mode === "minimal") {
    await runMinimalSeed(env);
    console.log("Seed minimal termine. Pour le seed de demonstration : SEED_MODE=demo");
    return;
  }

  if (mode === "demo") {
    // Refus avant toute ecriture : le seed minimal reecrit deja le SMTP de la plateforme.
    assertDemoSeedAllowed(env);
    await runMinimalSeed(env);
    await runDemoSeed({ env });
    return;
  }

  throw new Error(`SEED_MODE inconnu : ${mode} (minimal | demo | super-admin | reference)`);
}
