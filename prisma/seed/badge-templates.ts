import { prisma } from "../../src/lib/prisma";
import { defaultTemplateId, ensureReferenceTemplates } from "../../src/lib/badge-templates/install";

/**
 * Templates de badge livres avec l'application (v4 plan 12, spec 42) : installes par famille
 * absente, une famille presente n'est jamais reinstallee. Le template par defaut de la plateforme
 * n'est corrige que s'il pointe vers un template absent. `installedById` est un champ nu.
 */
export async function ensureBadgeTemplates(installedById: string): Promise<void> {
  await ensureReferenceTemplates(installedById);
  console.log("Templates de badge de reference installes.");
  const settings = await prisma.platformSettings.findUnique({ where: { id: "singleton" } });
  if (!settings) return;
  const pointsToExisting = (await prisma.installedBadgeTemplate.count({ where: { id: settings.badgeTemplateId } })) > 0;
  if (pointsToExisting) return;
  const fallback = await defaultTemplateId();
  if (fallback) {
    await prisma.platformSettings.update({ where: { id: "singleton" }, data: { badgeTemplateId: fallback } });
  }
}
