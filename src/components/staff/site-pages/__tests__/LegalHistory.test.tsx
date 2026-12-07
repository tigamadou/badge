import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LegalHistory, type LegalHistoryProps } from "../LegalHistory";
import type { LegalVersionRow } from "../legal-form";

const row = (over: Partial<LegalVersionRow>): LegalVersionRow => ({
  id: "v",
  documentKey: "terms",
  number: 1,
  change: "INITIAL",
  publishedAt: "2026-12-01T10:00:00.000Z",
  effectiveAt: "2026-12-01T10:00:00.000Z",
  cancelledAt: null,
  notifyByEmail: false,
  emailsEnqueuedAt: null,
  publishedBy: null,
  status: "PAST",
  acceptanceCount: 4,
  ...over,
});

const versions = [
  row({ id: "v4", number: 4, change: "MAJOR", status: "CANCELLED", cancelledAt: "2026-12-05T10:00:00.000Z", acceptanceCount: 0 }),
  row({ id: "v3", number: 3, change: "MAJOR", status: "UPCOMING", effectiveAt: "2027-01-05T23:00:00.000Z", acceptanceCount: 0 }),
  row({ id: "v2", number: 2, change: "MINOR", status: "CURRENT", acceptanceCount: 12 }),
  row({ id: "v1", number: 1, status: "PAST", acceptanceCount: 4 }),
];

const props: LegalHistoryProps = { documentKey: "terms", versions, requiresAcceptance: true, canReadAcceptances: true };

describe("LegalHistory (rendu)", () => {
  it("tableau et cartes : statut de chaque version, annulée jamais en vigueur", () => {
    const html = renderToStaticMarkup(<LegalHistory {...props} />);
    for (const label of ["En vigueur", "À venir", "Annulée", "Remplacée"]) expect(html).toContain(label);
    expect(html.match(/Annulée/g)?.length).toBe(2);
    expect(html).toContain("Historique des versions");
    expect(html).toContain("<table");
    expect(html).toContain("Version initiale");
    expect(html).toContain("Correction mineure");
    expect(html).toContain("Modification substantielle");
    expect(html).toContain("06/01/2027");
    expect(html).toContain("Lire<span class=\"sr-only\"> la version 3</span>");
  });

  it("colonne Acceptations et valeurs avec la permission, sur un document à accepter", () => {
    const html = renderToStaticMarkup(<LegalHistory {...props} />);
    expect(html).toContain("Acceptations");
    expect(html).toContain(">12<");
  });

  it("sans legal.acceptances.read : ni colonne ni nombre", () => {
    const html = renderToStaticMarkup(<LegalHistory {...props} canReadAcceptances={false} />);
    expect(html).not.toContain("Acceptations");
    expect(html).not.toContain(">12<");
  });

  it("document informatif : pas de colonne Acceptations", () => {
    const html = renderToStaticMarkup(<LegalHistory {...props} requiresAcceptance={false} />);
    expect(html).not.toContain("Acceptations");
  });

  it("liste vide", () => {
    const html = renderToStaticMarkup(<LegalHistory {...props} versions={[]} />);
    expect(html).toContain("Aucune version publiée");
    expect(html).not.toContain("<table");
  });
});
