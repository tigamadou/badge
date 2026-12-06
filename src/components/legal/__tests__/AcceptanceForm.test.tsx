import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));

import {
  AcceptanceForm,
  buildPayload,
  canSubmit,
  checkboxLabel,
  errorMessageFor,
  itemKey,
  type AcceptanceFormItem,
} from "@/components/legal/AcceptanceForm";

const base = { versionNumber: 2, renderedTextHash: "h".repeat(64), effectiveLabel: null, html: "<p>Texte</p>" };
const terms: AcceptanceFormItem = { ...base, key: "terms", versionId: "v1", orgId: null, orgName: null, title: "CGU, version 2", blocking: true };
const orgA: AcceptanceFormItem = { ...base, key: "service-terms", versionId: "v2", orgId: "a", orgName: "Alpha", title: "CS Alpha", blocking: true };
const orgB: AcceptanceFormItem = { ...orgA, orgId: "b", orgName: "Beta", title: "CS Beta" };
const upcoming: AcceptanceFormItem = { ...terms, versionId: "v3", blocking: false, effectiveLabel: "20/12/2026", title: "CGU, version 3" };

describe("AcceptanceForm : logique", () => {
  it("le bouton reste désactivé tant que toutes les cases bloquantes ne sont pas cochées", () => {
    const items = [terms, orgA, orgB];
    expect(canSubmit(items, {})).toBe(false);
    expect(canSubmit(items, { [itemKey(terms)]: true, [itemKey(orgA)]: true })).toBe(false);
    expect(canSubmit(items, { [itemKey(terms)]: true, [itemKey(orgA)]: true, [itemKey(orgB)]: true })).toBe(true);
  });

  it("une version à venir est facultative", () => {
    expect(canSubmit([terms, upcoming], { [itemKey(terms)]: true })).toBe(true);
  });

  it("construit le corps attendu : éléments bloquants, plus les à-venir cochés", () => {
    const checked = { [itemKey(terms)]: true };
    expect(buildPayload([terms, upcoming], checked, "/account")).toEqual({
      items: [{ versionId: "v1", orgId: null, renderedTextHash: "h".repeat(64) }],
      retour: "/account",
    });
    expect(buildPayload([terms, upcoming], { ...checked, [itemKey(upcoming)]: true }, "/x").items.map((i) => i.versionId)).toEqual(["v1", "v3"]);
  });

  it("libellés et messages", () => {
    expect(checkboxLabel(terms)).toContain("conditions générales d'utilisation");
    expect(checkboxLabel(orgA)).toContain("organisation Alpha");
    expect(checkboxLabel({ ...orgA, orgName: null }).endsWith("organisation.")).toBe(true);
    expect(errorMessageFor("RATE_LIMITED")).toContain("Trop de tentatives");
    expect(errorMessageFor("AUTRE")).toContain("a échoué");
    expect(errorMessageFor(undefined)).toContain("a échoué");
  });
});

describe("AcceptanceForm : rendu", () => {
  const render = (items: AcceptanceFormItem[], mailto: string | null) =>
    renderToStaticMarkup(<AcceptanceForm items={items} retour="/account" closeAccountMailto={mailto} />);

  it("une case non cochée par document et par organisation, bouton désactivé", () => {
    const html = render([terms, orgA, orgB], null);
    expect(html.match(/type="checkbox"/g)).toHaveLength(3);
    expect(html).not.toContain("checked");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>[^<]*Accepter et continuer|<button[^>]*type="submit"[^>]*disabled/);
    expect(html).toContain("Se déconnecter");
  });

  it("version à venir : date d'entrée en vigueur et case facultative", () => {
    const html = render([upcoming], null);
    expect(html).toContain("Entre en vigueur le 20/12/2026");
    expect(html).toContain("facultatif");
  });

  it("lien mailto présent ou masqué", () => {
    expect(render([terms], "mailto:a@b.test?subject=x")).toContain('href="mailto:a@b.test?subject=x"');
    expect(render([terms], null)).not.toContain("Demander la fermeture");
  });

  it("le HTML du rendu n'est injecté que dans la zone de texte", () => {
    const html = render([{ ...terms, title: "<b>Titre</b>" }], null);
    expect(html).toContain("<p>Texte</p>");
    expect(html).toContain("&lt;b&gt;Titre&lt;/b&gt;");
    expect(html).not.toContain("<b>Titre</b>");
  });
});
