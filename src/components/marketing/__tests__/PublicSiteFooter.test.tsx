import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PublicSiteFooter } from "../PublicSiteFooter";

describe("PublicSiteFooter", () => {
  const html = renderToStaticMarkup(<PublicSiteFooter />);

  it("ne propose plus la vérification ni la galerie des écrans", () => {
    for (const absent of ['href="/verify"', 'href="/styleguide"', "Vérifier un badge", "Galerie des écrans"]) {
      expect(html).not.toContain(absent);
    }
  });

  it("garde les autres liens", () => {
    for (const href of ["/fonctionnalites", "/tarifs", "/login", "/a-propos", "/contact", "/mentions-legales", "/confidentialite", "/cgu"]) {
      expect(html).toContain(`href="${href}"`);
    }
  });
});
