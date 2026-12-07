import type { LegalDocumentKey } from "@/lib/legal/registry";

// Titres h1 fixes : valables même sans version en base (repli, métadonnées).
export const TITLES: Record<LegalDocumentKey, string> = {
  "legal-notice": "Mentions légales",
  privacy: "Politique de confidentialité",
  cookies: "Politique relative aux cookies",
  terms: "Conditions générales d'utilisation",
  "service-terms": "Conditions de service",
};
