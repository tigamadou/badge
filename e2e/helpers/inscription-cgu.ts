import type { Page } from "@playwright/test";
import { cleanupLegal, seedLegalVersion } from "../transverse/acceptation-helpers";

// Coche la case « J'accepte les CGU » des écrans d'inscription (/register, /setup-password).
export async function acceptTermsOnRegister(page: Page): Promise<void> {
  await page.getByRole("checkbox", { name: /j'accepte les cgu/i }).check();
}

// La version de base des CGU porte des variables ({{editeur.denomination}}…) que seuls des réglages légaux
// renseignés résolvent : sans eux, `recordAcceptance` refuse (TEXT_UNRESOLVED). Les parcours qui créent
// réellement un compte posent donc une version sans variable, retirée par `cleanupInscriptionLegal`.
export async function seedInscriptionTerms(): Promise<{ termsId: string; serviceId: string }> {
  await cleanupLegal();
  const terms = await seedLegalVersion({ key: "terms", offset: 1, change: "INITIAL" });
  const service = await seedLegalVersion({ key: "service-terms", offset: 2, change: "INITIAL" });
  return { termsId: terms.id, serviceId: service.id };
}

export const cleanupInscriptionLegal = cleanupLegal;
