import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement, ReactNode } from "react";
import ErrorPage from "@/app/error";
import GlobalError from "@/app/global-error";

const error = Object.assign(new Error("secret-sql-FAKE-123"), { digest: "digest-FAKE" });

// Parcourt l'arbre React (sans l'exécuter) pour retrouver le premier onRetry.
function findOnRetry(node: ReactNode): (() => void) | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findOnRetry(n);
      if (r) return r;
    }
    return null;
  }
  const el = node as ReactElement<{ onRetry?: () => void; children?: ReactNode }>;
  if (el.props?.onRetry) return el.props.onRetry;
  return findOnRetry(el.props?.children);
}

describe.each([
  ["ErrorPage", ErrorPage],
  ["GlobalError", GlobalError],
])("%s", (_name, Page) => {
  const reset = vi.fn();
  const html = renderToStaticMarkup(<Page error={error} reset={reset} />);

  it("affiche Réessayer, Retour à l'accueil et noindex", () => {
    expect(html).toContain("Réessayer");
    expect(html).toContain("Retour à l&#x27;accueil");
    expect(html).toContain("noindex");
    expect(html).toContain("Une erreur est survenue");
  });

  it("n'expose aucun détail technique", () => {
    expect(html).not.toContain("secret-sql-FAKE-123");
    expect(html).not.toContain("digest-FAKE");
  });

  it("Réessayer appelle reset", () => {
    const onRetry = findOnRetry(Page({ error, reset }));
    expect(onRetry).toBeTypeOf("function");
    onRetry!();
    expect(reset).toHaveBeenCalledTimes(1);
  });
});

describe("GlobalError", () => {
  it("porte son propre html lang=fr", () => {
    expect(renderToStaticMarkup(<GlobalError error={error} reset={() => {}} />)).toContain('<html lang="fr"');
  });
});
