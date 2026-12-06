import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const getServerSession = vi.fn();
vi.mock("next-auth", () => ({ getServerSession: (...a: unknown[]) => getServerSession(...a) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

// Le pied de page est asynchrone (lecture des réglages) : couvert par son propre test.
vi.mock("@/components/marketing/PublicSiteFooter", () => ({ PublicSiteFooter: () => <footer>pied</footer> }));

import MarketingLayout from "../layout";

async function render() {
  return renderToStaticMarkup(await MarketingLayout({ children: <p>contenu</p> }));
}

describe("MarketingLayout", () => {
  beforeEach(() => getServerSession.mockReset());

  it("sans session : contenu affiché, pas de Mon espace", async () => {
    getServerSession.mockResolvedValue(null);
    const html = await render();
    expect(html).toContain("contenu");
    expect(html).not.toContain("Mon espace");
  });

  it("avec session : Mon espace dans l'en-tête", async () => {
    getServerSession.mockResolvedValue({ user: { id: "u1" } });
    const html = await render();
    expect(html).toContain("contenu");
    expect(html).toContain("Mon espace");
  });
});
