import { describe, it, expect } from "vitest";
import { SITE_PAGES, getRegistryPage, isSitePageKey } from "../registry";
import { DESCRIPTION_MAX, TITLE_MAX } from "../limits";

const EXPECTED: Record<string, [string, string, string]> = {
  home: ["/", "Badge — Inscriptions, badges & contrôle d'accès pour vos événements", "Collectez les inscriptions, modérez-les, générez des badges PDF avec QR code et contrôlez chaque entrée par scan, depuis une seule plateforme."],
  features: ["/fonctionnalites", "Badge — Fonctionnalités", "De l'inscription en ligne au contrôle d'accès sur site : tout ce qu'il faut pour gérer un événement de bout en bout."],
  pricing: ["/tarifs", "Badge — Tarifs", "Des offres simples, à l'usage. Changez d'offre à tout moment."],
  about: ["/a-propos", "Badge — À propos", "Badge est née d'un constat simple : gérer les inscriptions, imprimer des badges et contrôler les accès ne devrait pas être un patchwork d'outils."],
  contact: ["/contact", "Badge — Contact", "Demandez une démonstration ou posez-nous vos questions. Notre équipe vous répond sous un jour ouvré."],
  "legal-notice": ["/mentions-legales", "Badge — Mentions légales", "Mentions légales de la plateforme Badge."],
  privacy: ["/confidentialite", "Badge — Politique de confidentialité", "Comment Badge protège et traite les données personnelles, conformément au RGPD."],
  terms: ["/cgu", "Badge — Conditions générales d'utilisation", "Conditions générales d'utilisation de la plateforme Badge."],
};

describe("registre des pages publiques", () => {
  it("porte huit pages à clés et chemins uniques", () => {
    expect(SITE_PAGES).toHaveLength(8);
    expect(new Set(SITE_PAGES.map((p) => p.key)).size).toBe(8);
    expect(new Set(SITE_PAGES.map((p) => p.path)).size).toBe(8);
    for (const page of SITE_PAGES) expect(page.path.startsWith("/")).toBe(true);
  });

  it("reprend mot pour mot les titres et descriptions actuels, dans les limites", () => {
    for (const page of SITE_PAGES) {
      const [path, title, description] = EXPECTED[page.key];
      expect(page.path).toBe(path);
      expect(page.defaultTitle).toBe(title);
      expect(page.defaultDescription).toBe(description);
      expect(page.defaultTitle.length).toBeLessThanOrEqual(TITLE_MAX);
      expect(page.defaultDescription.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
      expect(page.label.length).toBeGreaterThan(0);
    }
  });

  it("reconnaît les clés et renvoie la définition", () => {
    expect(isSitePageKey("about")).toBe(true);
    expect(isSitePageKey("nope")).toBe(false);
    expect(getRegistryPage("terms").path).toBe("/cgu");
  });
});
