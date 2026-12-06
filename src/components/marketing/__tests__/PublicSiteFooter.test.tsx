import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PublicSiteFooterView } from "../PublicSiteFooter";

const EMPTY = { email: "", supportEmail: "", phone: "", address: "", hours: "", privacyEmail: "" };
const FULL = { ...EMPTY, email: "contact@exemple.test", phone: "+229 00 00 00 00", address: "1 rue Fictive, Cotonou", hours: "Lun-Ven 9h-17h" };

describe("PublicSiteFooterView", () => {
  const html = renderToStaticMarkup(<PublicSiteFooterView contact={EMPTY} year={2030} />);

  it("ne propose plus la vérification ni la galerie des écrans", () => {
    for (const absent of ['href="/verify"', 'href="/styleguide"', "Vérifier un badge", "Galerie des écrans"]) {
      expect(html).not.toContain(absent);
    }
  });

  it("garde les anciens liens et ajoute les cinq pages légales", () => {
    for (const href of [
      "/fonctionnalites", "/tarifs", "/login", "/a-propos", "/contact",
      "/mentions-legales", "/confidentialite", "/cookies", "/cgu", "/conditions-de-service",
    ]) {
      expect(html).toContain(`href="${href}"`);
    }
  });

  it("affiche les coordonnées fournies", () => {
    const h = renderToStaticMarkup(<PublicSiteFooterView contact={FULL} denomination="Acme SARL" year={2030} />);
    expect(h).toContain('href="mailto:contact@exemple.test"');
    for (const t of ["+229 00 00 00 00", "1 rue Fictive, Cotonou", "Lun-Ven 9h-17h", "© 2030 Acme SARL"]) {
      expect(h).toContain(t);
    }
  });

  it("n'affiche ni ligne vide ni bloc de coordonnées quand tout est vide", () => {
    expect(html).not.toContain("<address");
    expect(html).not.toContain("mailto:");
    expect(html).toContain("© 2030 Badge");
    const partial = renderToStaticMarkup(<PublicSiteFooterView contact={{ ...EMPTY, phone: "01" }} year={2030} />);
    expect(partial).toContain("<address");
    expect(partial).not.toContain("mailto:");
  });

  it("ne code aucune valeur de contact en dur", () => {
    expect(html).not.toContain("badge.app");
  });
});
