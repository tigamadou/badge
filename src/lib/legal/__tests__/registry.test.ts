import { describe, it, expect } from "vitest";
import {
  LEGAL_DOCUMENTS,
  LEGAL_DOCUMENT_KEYS,
  LEGAL_FALLBACK_CONTACT_EMAIL,
  getLegalDocument,
  isLegalDocumentKey,
} from "@/lib/legal/registry";

describe("registre des documents légaux", () => {
  it("liste les cinq clés dans l'ordre", () => {
    expect([...LEGAL_DOCUMENT_KEYS]).toEqual(["legal-notice", "privacy", "cookies", "terms", "service-terms"]);
    expect(LEGAL_DOCUMENTS.map((d) => d.key)).toEqual([...LEGAL_DOCUMENT_KEYS]);
  });

  it("fixe les chemins et les libellés", () => {
    expect(LEGAL_DOCUMENTS.map((d) => d.path)).toEqual([
      "/mentions-legales",
      "/confidentialite",
      "/cookies",
      "/cgu",
      "/conditions-de-service",
    ]);
    expect(LEGAL_DOCUMENTS.map((d) => d.label)).toEqual([
      "Mentions légales",
      "Politique de confidentialité",
      "Cookies",
      "Conditions générales d'utilisation",
      "Conditions de service",
    ]);
  });

  it("n'exige l'acceptation que pour terms et service-terms", () => {
    expect(LEGAL_DOCUMENTS.map((d) => [d.key, d.requiresAcceptance, d.acceptedBy])).toEqual([
      ["legal-notice", false, null],
      ["privacy", false, null],
      ["cookies", false, null],
      ["terms", true, "user"],
      ["service-terms", true, "org-owner"],
    ]);
  });

  it("reconnaît les clés valides seulement", () => {
    expect(isLegalDocumentKey("terms")).toBe(true);
    expect(isLegalDocumentKey("service-terms")).toBe(true);
    expect(isLegalDocumentKey("autre")).toBe(false);
    expect(isLegalDocumentKey(42)).toBe(false);
    expect(isLegalDocumentKey(null)).toBe(false);
  });

  it("retrouve un document par clé", () => {
    expect(getLegalDocument("cookies").path).toBe("/cookies");
  });

  it("expose l'adresse de repli", () => {
    expect(LEGAL_FALLBACK_CONTACT_EMAIL).toBe("contact@badge.app");
  });
});
