import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

let pathname = "/org/abc/events/new";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("@/content/page-docs/index.generated", async () => ({
  PAGE_DOC_INDEX: (await import("@/lib/page-docs/__tests__/fixtures")).FIXTURE_INDEX,
}));
import { PageDocButton } from "../PageDocButton";
import { PageDocPanelContent, PanelFrame, exitDelayMs } from "../PageDocPanel";
import { DocBody } from "../DocBody";

describe("PageDocButton", () => {
  it("rend le bouton « ? » quand la page courante a une doc", () => {
    pathname = "/org/abc/events/new";
    const html = renderToStaticMarkup(<PageDocButton />);
    expect(html).toContain('aria-label="Aide sur cette page"');
    expect(html).toContain('aria-expanded="false"');
  });

  it("ne rend rien sans doc pour la page", () => {
    pathname = "/org/abc/pas-de-doc";
    expect(renderToStaticMarkup(<PageDocButton />)).toBe("");
    pathname = "/platform/organizations/xyz/inconnue";
    expect(renderToStaticMarkup(<PageDocButton />)).toBe("");
  });
});

describe("exitDelayMs", () => {
  it("null sans animation, sinon la plus grande duree + 150 ms, 300 ms si illisible", () => {
    expect(exitDelayMs("none", "0s")).toBeNull();
    expect(exitDelayMs("", "0s")).toBeNull();
    expect(exitDelayMs("page-doc-drawer-out", "0.2s")).toBe(350);
    expect(exitDelayMs("a, b", "200ms, 0.3s")).toBe(450);
    expect(exitDelayMs("x", "abc")).toBe(300);
  });
});

describe("panneau", () => {
  it("affiche chargement, erreur avec « Réessayer » et la doc avec sa date et le lien", () => {
    const noop = () => undefined;
    expect(renderToStaticMarkup(<PageDocPanelContent state={{ status: "loading" }} onRetry={noop} />)).toContain("Chargement de l&#x27;aide");
    const error = renderToStaticMarkup(<PageDocPanelContent state={{ status: "error" }} onRetry={noop} />);
    expect(error).toContain("Réessayer");
    expect(error).toContain('role="alert"');
    const ready = renderToStaticMarkup(
      <PageDocPanelContent
        state={{ status: "ready", doc: { title: "T", updatedAt: "2026-11-20", html: "<p>Corps</p>", docsHref: "/org/x/docs" } }}
        onRetry={noop}
      />,
    );
    expect(ready).toContain("<p>Corps</p>");
    expect(ready).toContain("Mise à jour le 20 Novembre . 2026");
    expect(ready).toContain('href="/org/x/docs"');
    expect(ready).toContain("Toute la documentation");
  });

  it("le cadre est une boîte de dialogue modale, plein écran sous sm", () => {
    const html = renderToStaticMarkup(
      <PanelFrame title="Créer un évènement" onClose={() => undefined}>
        <DocBody html="<h2>Titre</h2>" />
      </PanelFrame>,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-label="Créer un évènement"');
    expect(html).toContain("w-full");
    expect(html).toContain("sm:max-w-md");
    expect(html).toContain('aria-label="Fermer l&#x27;aide"');
  });

  it("le cadre porte l'etat ouvert/ferme et devient inerte a la sortie", () => {
    const open = renderToStaticMarkup(<PanelFrame title="T" onClose={() => undefined}>x</PanelFrame>);
    expect(open).toContain('data-state="open"');
    expect(open).toContain("page-doc-overlay");
    expect(open).toContain("page-doc-drawer");
    expect(open).not.toContain("pointer-events-none");
    const closing = renderToStaticMarkup(<PanelFrame title="T" onClose={() => undefined} closing>x</PanelFrame>);
    expect(closing).toContain('data-state="closed"');
    expect(closing).toContain('aria-hidden="true"');
    expect(closing).toContain("pointer-events-none");
  });
});
