import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToReadableStream } from "react-dom/server";
import { makeLegalVersion, seedFactories } from "@/test/factories";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));

import CguPage from "@/app/(marketing)/cgu/page";
import ConfidentialitePage from "@/app/(marketing)/confidentialite/page";
import MentionsLegalesPage from "@/app/(marketing)/mentions-legales/page";

const PAGES = [
  { name: "cgu", Page: CguPage, key: "terms", h1: "Conditions générales d&#x27;utilisation" },
  { name: "confidentialite", Page: ConfidentialitePage, key: "privacy", h1: "Politique de confidentialité" },
  { name: "mentions-legales", Page: MentionsLegalesPage, key: "legal-notice", h1: "Mentions légales" },
] as const;

beforeEach(() => seedFactories(47));

describe.each(PAGES)("page $name", ({ Page, key, h1 }) => {
  it("rend son h1 et lit sa clé légale", async () => {
    await makeLegalVersion(key, { body: `Contenu de ${key}`, effectiveAt: new Date(Date.now() - 86_400_000) });
    const stream = await renderToReadableStream(Page({ searchParams: Promise.resolve({}) }));
    await stream.allReady;
    const html = await new Response(stream).text();
    expect(html).toContain(h1);
    expect(html).toContain(`Contenu de ${key}`);
  });
});
