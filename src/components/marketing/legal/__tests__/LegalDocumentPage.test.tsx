import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToReadableStream } from "react-dom/server";
import { fillLegalSettings, makeLegalVersion, seedFactories } from "@/test/factories";

const notFound = vi.hoisted(() => vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
}));
vi.mock("next/navigation", () => ({ notFound }));

const failure = vi.hoisted(() => ({ current: false }));
vi.mock("@/lib/legal/versions-read", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/legal/versions-read")>();
  return {
    ...original,
    getCurrentVersion: (...args: Parameters<typeof original.getCurrentVersion>) => {
      if (failure.current) throw new Error("base illisible");
      return original.getCurrentVersion(...args);
    },
  };
});

import { LegalDocumentPage } from "../LegalDocumentPage";

async function render(documentKey: Parameters<typeof LegalDocumentPage>[0]["documentKey"], version?: string | string[]) {
  const stream = await renderToReadableStream(await LegalDocumentPage({ documentKey, searchParams: Promise.resolve({ version }) }));
  await stream.allReady;
  return new Response(stream).text();
}

const day = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * day);
const ahead = (days: number) => new Date(Date.now() + days * day);

beforeEach(() => {
  seedFactories(47);
  failure.current = false;
  notFound.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("LegalDocumentPage", () => {
  it("affiche la ligne de version, le contenu et l'historique", async () => {
    await makeLegalVersion("terms", { number: 1, effectiveAt: ago(40), change: "INITIAL" });
    await makeLegalVersion("terms", { number: 2, body: "## Article un\n\nTexte", effectiveAt: ago(3) });
    const html = await render("terms");
    expect(html).toContain("Conditions générales d&#x27;utilisation");
    expect(html).toMatch(/Version 2 — en vigueur depuis le \d{2}\/\d{2}\/\d{4}/);
    expect(html).toContain("<h2>Article un</h2>");
    expect(html).toContain("Historique des versions");
    expect(html).toContain('href="/cgu?version=1"');
    expect(html).toContain("(affichée)");
  });

  it("variable vide : [non renseigné]", async () => {
    await fillLegalSettings({ editeurIfu: "" });
    await makeLegalVersion("legal-notice", { body: "IFU : {{editeur.ifu}}", effectiveAt: ago(1) });
    const html = await render("legal-notice");
    expect(html).toContain("[non renseigné]");
    expect(html).not.toContain("{{");
  });

  it("encart de version à venir avec lien", async () => {
    await makeLegalVersion("privacy", { number: 1, effectiveAt: ago(5) });
    await makeLegalVersion("privacy", { number: 2, effectiveAt: ahead(10) });
    const html = await render("privacy");
    expect(html).toContain("Une nouvelle version entre en vigueur le");
    expect(html).toContain('href="/confidentialite?version=2"');
  });

  it("version annulée marquée", async () => {
    await makeLegalVersion("privacy", { number: 1, effectiveAt: ago(5) });
    await makeLegalVersion("privacy", { number: 2, effectiveAt: ago(2), cancelledAt: ago(1) });
    const html = await render("privacy", "2");
    expect(html).toContain("Version 2 — annulée");
    expect(html).toContain("jamais entrée en vigueur");
  });

  it("ancienne version et version à venir : bandeaux", async () => {
    await makeLegalVersion("cookies", { number: 1, effectiveAt: ago(9) });
    await makeLegalVersion("cookies", { number: 2, effectiveAt: ago(2) });
    await makeLegalVersion("cookies", { number: 3, effectiveAt: ahead(7) });
    expect(await render("cookies", "1")).toContain("n&#x27;est plus en vigueur");
    const upcoming = await render("cookies", "3");
    expect(upcoming).toContain("Version 3 — entre en vigueur le");
    expect(upcoming).toContain("pas encore en vigueur");
    expect(upcoming).not.toContain("Une nouvelle version entre en vigueur");
  });

  it("repli : base illisible, aucune version", async () => {
    for (const setup of [() => { failure.current = true; }, () => {}]) {
      setup();
      const html = await render("service-terms");
      expect(html).toContain("<h1");
      expect(html).toContain("Conditions de service");
      expect(html).toContain("Document momentanément indisponible");
      expect(html).toContain("mailto:contact@badge.app");
      expect(html).not.toContain("{{");
    }
  });

  it("notFound pour ?version=abc", async () => {
    await expect(render("terms", "abc")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  it("le HTML hostile est neutralisé de bout en bout", async () => {
    await makeLegalVersion("terms", { body: "<script>alert(1)</script>\n\n[x](javascript:alert(1))", effectiveAt: ago(1) });
    const html = await render("terms");
    expect(html).not.toContain("<script>alert");
    expect(html).not.toMatch(/href="javascript:/i);
  });
});
