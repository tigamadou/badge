import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SearchPreview, truncate } from "../SearchPreview";

const base = { defaultTitle: "Titre défaut", defaultDescription: "Description défaut", url: "https://x.test/a" };

describe("truncate", () => {
  it("laisse un texte court et coupe un texte long avec une ellipse", () => {
    expect(truncate("court", 160)).toBe("court");
    const out = truncate("a".repeat(200), 160);
    expect(out).toHaveLength(160);
    expect(out.endsWith("…")).toBe(true);
  });
});

describe("SearchPreview", () => {
  it("reflète la saisie et tronque la description à 160", () => {
    const html = renderToStaticMarkup(<SearchPreview {...base} title="Mon titre" description={"b".repeat(200)} />);
    expect(html).toContain("Mon titre");
    expect(html).toContain("https://x.test/a");
    expect(html).toContain("b".repeat(158) + "…");
    expect(html).not.toContain("b".repeat(161));
  });

  it("retombe sur le défaut quand le champ est vide ou en espaces", () => {
    const html = renderToStaticMarkup(<SearchPreview {...base} title="  " description="" />);
    expect(html).toContain("Titre défaut");
    expect(html).toContain("Description défaut");
  });
});
