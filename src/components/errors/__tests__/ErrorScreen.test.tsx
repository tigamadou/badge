import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ErrorScreen } from "../ErrorScreen";

describe("ErrorScreen", () => {
  const html = renderToStaticMarkup(
    <ErrorScreen code="404" title="Page introuvable" message="Un message.">
      <a href="/">Action test</a>
    </ErrorScreen>,
  );

  it("affiche logo, code, titre, message et actions", () => {
    expect(html).toContain("logo.svg");
    expect(html).toContain("404");
    expect(html).toMatch(/<h1[^>]*>Page introuvable<\/h1>/);
    expect(html).toContain("Un message.");
    expect(html).toContain("Action test");
  });

  it("le logo renvoie a l'accueil", () => {
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*aria-label="[^"]+"|<a[^>]*aria-label="[^"]+"[^>]*href="\/"/);
  });
});
