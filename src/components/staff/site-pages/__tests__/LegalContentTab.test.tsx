import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { LegalContentTab, type LegalContentTabProps } from "../LegalContentTab";
import { groupVariables, type LegalVersionRow } from "../legal-form";

const row = (over: Partial<LegalVersionRow>): LegalVersionRow => ({
  id: "v1",
  documentKey: "terms",
  number: 1,
  change: "INITIAL",
  publishedAt: "2026-12-01T10:00:00.000Z",
  effectiveAt: "2026-12-01T10:00:00.000Z",
  cancelledAt: null,
  notifyByEmail: false,
  emailsEnqueuedAt: null,
  publishedBy: null,
  status: "CURRENT",
  acceptanceCount: null,
  ...over,
});

const props: LegalContentTabProps = {
  documentKey: "terms",
  label: "Conditions générales d'utilisation",
  requiresAcceptance: true,
  content: { draft: { body: "# Titre\n\nTexte du brouillon", updatedAt: null }, versions: [row({})], currentNumber: 1, upcomingNumber: null },
  variables: groupVariables({ "editeur.denomination": "Acme" }),
  maxLength: 200000,
  canEdit: true,
  canPublish: false,
  canReadAcceptances: false,
  now: "2026-12-07T10:00:00.000Z",
};

describe("LegalContentTab (éditeur)", () => {
  it("zone Markdown avec le texte initial, enregistrement et version en vigueur", () => {
    const html = renderToStaticMarkup(<LegalContentTab {...props} />);
    expect(html).toContain('id="legal-body"');
    expect(html).toContain("font-mono");
    expect(html).toContain('maxLength="200000"');
    expect(html).toContain("Texte du brouillon");
    expect(html).toContain("Enregistrer le brouillon");
    expect(html).toContain("Version en vigueur");
    expect(html).toContain("version 1");
    expect(html).not.toContain("Modifications non enregistrées");
    expect(html).not.toContain("legal-upcoming");
  });

  it("indique la version à venir avec sa date locale", () => {
    const upcoming = row({ number: 2, status: "UPCOMING", effectiveAt: "2027-01-05T23:00:00.000Z" });
    const html = renderToStaticMarkup(
      <LegalContentTab {...props} content={{ ...props.content, versions: [upcoming, row({})], upcomingNumber: 2 }} />,
    );
    expect(html).toContain("legal-upcoming");
    expect(html).toContain("version 2");
    expect(html).toContain("06/01/2027");
  });

  it("variables : groupes dans l'ordre, valeur vide signalée, boutons Insérer actifs", () => {
    const html = renderToStaticMarkup(<LegalContentTab {...props} />);
    const order = ["Éditeur", "Hébergeur", "Données personnelles", "Contact"].map((t) => html.indexOf(`aria-label="${t}"`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain("Acme");
    expect(html).toContain("vide — bloque la publication");
    expect(html).toContain("{{editeur.denomination}}");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Insérer/);
  });

  it("lecture seule sans site_pages.update : zone et boutons désactivés, aucun enregistrement", () => {
    const html = renderToStaticMarkup(<LegalContentTab {...props} canEdit={false} />);
    expect(html).toContain("lecture seule");
    expect(html).toMatch(/<textarea[^>]*disabled=""/);
    expect(html).not.toContain("Enregistrer le brouillon");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Insérer/);
  });
});
