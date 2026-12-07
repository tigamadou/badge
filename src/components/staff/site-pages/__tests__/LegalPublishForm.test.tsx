import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { LegalCancelButton, LegalPublishForm, PublishFailureAlert, type LegalPublishFormProps } from "../LegalPublishForm";
import { LegalContentTab } from "../LegalContentTab";
import { groupVariables, MSG_SAVE_FIRST, MSG_UPCOMING_EXISTS, type LegalVersionRow } from "../legal-form";

const NOW = "2026-12-07T10:00:00.000Z";
const base: LegalPublishFormProps = {
  documentKey: "terms",
  label: "Conditions générales d'utilisation",
  requiresAcceptance: true,
  dirty: false,
  hasUpcoming: false,
  now: NOW,
};

describe("LegalPublishForm (rendu)", () => {
  it("mineure par défaut : deux types, pas de date, Publier actif", () => {
    const html = renderToStaticMarkup(<LegalPublishForm {...base} />);
    expect(html).toContain("Publier une version");
    expect(html).toContain("Correction mineure");
    expect(html).toContain("Modification substantielle");
    expect(html).not.toContain('type="date"');
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Publier/);
  });

  it("substantielle à accepter : date min lendemain, défaut J+30, texte d'e-mail", () => {
    const html = renderToStaticMarkup(<LegalPublishForm {...base} initialChange="MAJOR" />);
    expect(html).toContain('type="date"');
    expect(html).toContain('min="2026-12-08"');
    expect(html).toContain('value="2027-01-06"');
    expect(html).toContain("Un e-mail sera envoyé aux personnes concernées.");
    expect(html).not.toContain("Informer par e-mail");
  });

  it("substantielle informative : case e-mail, pas de date", () => {
    const html = renderToStaticMarkup(<LegalPublishForm {...base} requiresAcceptance={false} initialChange="MAJOR" />);
    expect(html).toContain("Informer par e-mail");
    expect(html).toContain('aria-checked="false"');
    expect(html).not.toContain('type="date"');
  });

  it("brouillon modifié : Publier désactivé avec le message", () => {
    const html = renderToStaticMarkup(<LegalPublishForm {...base} dirty />);
    expect(html).toContain(MSG_SAVE_FIRST);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Publier/);
  });

  it("version à venir : Publier désactivé avec le message", () => {
    const html = renderToStaticMarkup(<LegalPublishForm {...base} hasUpcoming />);
    expect(html).toContain(MSG_UPCOMING_EXISTS.replace("'", "&#x27;"));
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Publier/);
  });
});

describe("PublishFailureAlert et LegalCancelButton", () => {
  it("affiche message et listes de variables", () => {
    const html = renderToStaticMarkup(<PublishFailureAlert failure={{ message: "Refusé.", unknown: ["a.b"], empty: ["editeur.rccm", "contact.email"] }} />);
    expect(html).toContain("Refusé.");
    expect(html).toContain("Variables inconnues : a.b");
    expect(html).toContain("Variables vides : editeur.rccm, contact.email");
  });
  it("409 sans variables : message seul", () => {
    const html = renderToStaticMarkup(<PublishFailureAlert failure={{ message: "Version à venir.", unknown: [], empty: [] }} />);
    expect(html).toContain("Version à venir.");
    expect(html).not.toContain("Variables");
  });
  it("bouton d'annulation", () => {
    expect(renderToStaticMarkup(<LegalCancelButton documentKey="terms" number={3} />)).toContain("Annuler la version 3");
  });
});

describe("LegalContentTab : blocs selon la permission de publier", () => {
  const upcoming: LegalVersionRow = {
    id: "v2", documentKey: "terms", number: 2, change: "MAJOR", publishedAt: NOW, effectiveAt: "2027-01-05T23:00:00.000Z",
    cancelledAt: null, notifyByEmail: true, emailsEnqueuedAt: null, publishedBy: null, status: "UPCOMING", acceptanceCount: null,
  };
  const tab = {
    documentKey: "terms", label: "CGU", requiresAcceptance: true, variables: groupVariables({}), maxLength: 200000,
    content: { draft: { body: "x", updatedAt: null }, versions: [upcoming], currentNumber: null, upcomingNumber: 2 },
    canEdit: true, canReadAcceptances: false, now: NOW,
  };
  it("avec legal.publish : formulaire et annulation de la version à venir", () => {
    const html = renderToStaticMarkup(<LegalContentTab {...tab} canPublish />);
    expect(html).toContain("Publier une version");
    expect(html).toContain("Annuler la version 2");
    expect(html).toContain(MSG_UPCOMING_EXISTS.replace("'", "&#x27;"));
  });
  it("sans legal.publish : ni formulaire ni bouton Annuler", () => {
    const html = renderToStaticMarkup(<LegalContentTab {...tab} canPublish={false} />);
    expect(html).not.toContain("Publier une version");
    expect(html).not.toContain("Annuler la version");
    expect(html).toContain("version 2");
  });
});
