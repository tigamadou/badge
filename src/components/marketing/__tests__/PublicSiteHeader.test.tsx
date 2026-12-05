import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

import { PublicSiteHeader } from "../PublicSiteHeader";

describe("PublicSiteHeader", () => {
  it("anonyme : propose Se connecter, pas Mon espace", () => {
    const html = renderToStaticMarkup(<PublicSiteHeader />);
    expect(html).toContain("Se connecter");
    expect(html).toContain('href="/login"');
    expect(html).not.toContain("Mon espace");
  });

  it("connecté : propose Mon espace vers /select, plus Se connecter", () => {
    const html = renderToStaticMarkup(<PublicSiteHeader signedIn />);
    expect(html).toContain("Mon espace");
    expect(html).toContain('href="/select"');
    expect(html).not.toContain("Se connecter");
    expect(html).not.toContain('href="/login"');
    expect(html).toContain("Demander une démo");
  });
});
