import { describe, it, expect } from "vitest";
import { legalTextHash, renderLegal, renderLegalHtml } from "@/lib/legal/render";

describe("renderLegal", () => {
  it("résout les variables puis rend le Markdown", () => {
    const r = renderLegal("## Éditeur\n\n{{editeur.denomination}} ({{foo}}) {{contact.email}}", {
      "editeur.denomination": "Acme",
    });
    expect(r.text).toBe("## Éditeur\n\nAcme ({{foo}}) ");
    expect(r.html).toContain("<h2>Éditeur</h2>");
    expect(r.html).toContain("Acme");
    expect(r.unknown).toEqual(["foo"]);
    expect(r.empty).toEqual(["contact.email"]);
  });

  it("échappe le HTML brut même venant d'une valeur", () => {
    const html = renderLegalHtml("{{editeur.denomination}}", { "editeur.denomination": "<script>alert(1)</script>" });
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
  });

  it("une valeur ne peut pas injecter de lien ni de titre", () => {
    const html = renderLegalHtml("{{editeur.denomination}}", { "editeur.denomination": "# t [x](https://e.fr)" });
    expect(html).not.toContain("<h1");
    expect(html).not.toContain("<a ");
  });
});

describe("legalTextHash", () => {
  it("est stable, hexadécimal sur 64 caractères et sensible à un caractère", () => {
    const h = legalTextHash("Bonjour é");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(legalTextHash("Bonjour é")).toBe(h);
    expect(legalTextHash("Bonjour e")).not.toBe(h);
  });
});
