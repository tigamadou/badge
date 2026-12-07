// Registre fermé des cinq documents légaux (spec 47, § 5.2).
export const LEGAL_DOCUMENT_KEYS = ["legal-notice", "privacy", "cookies", "terms", "service-terms"] as const;

export type LegalDocumentKey = (typeof LEGAL_DOCUMENT_KEYS)[number];
export type LegalAcceptedBy = "user" | "org-owner";

export type LegalDocumentDef = {
  key: LegalDocumentKey;
  path: string;
  label: string;
  requiresAcceptance: boolean;
  acceptedBy: LegalAcceptedBy | null;
};

export const LEGAL_DOCUMENTS: readonly LegalDocumentDef[] = [
  { key: "legal-notice", path: "/mentions-legales", label: "Mentions légales", requiresAcceptance: false, acceptedBy: null },
  { key: "privacy", path: "/confidentialite", label: "Politique de confidentialité", requiresAcceptance: false, acceptedBy: null },
  { key: "cookies", path: "/cookies", label: "Cookies", requiresAcceptance: false, acceptedBy: null },
  { key: "terms", path: "/cgu", label: "Conditions générales d'utilisation", requiresAcceptance: true, acceptedBy: "user" },
  { key: "service-terms", path: "/conditions-de-service", label: "Conditions de service", requiresAcceptance: true, acceptedBy: "org-owner" },
];

// Adresse affichée quand la base est illisible (les pages ne peuvent pas lire PlatformSettings).
export const LEGAL_FALLBACK_CONTACT_EMAIL = "contact@badge.app";

export function isLegalDocumentKey(value: unknown): value is LegalDocumentKey {
  return typeof value === "string" && (LEGAL_DOCUMENT_KEYS as readonly string[]).includes(value);
}

export function getLegalDocument(key: LegalDocumentKey): LegalDocumentDef {
  return LEGAL_DOCUMENTS.find((d) => d.key === key)!;
}
