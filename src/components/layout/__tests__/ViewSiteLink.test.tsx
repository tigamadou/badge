import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ViewSiteLink } from "../ViewSiteLink";

describe("ViewSiteLink", () => {
  const html = renderToStaticMarkup(<ViewSiteLink />);

  it("pointe vers l'accueil avec un nom accessible", () => {
    expect(html).toContain('href="/"');
    expect(html).toContain('aria-label="Voir le site"');
  });

  it("n'affiche le libellé qu'à partir de sm", () => {
    expect(html).toContain('<span class="hidden sm:inline">Voir le site</span>');
  });

  it("reste dans le même onglet", () => {
    expect(html).not.toContain("_blank");
  });
});
