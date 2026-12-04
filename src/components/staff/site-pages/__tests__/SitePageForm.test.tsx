import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { SitePageForm, type SitePageFormProps } from "../SitePageForm";
import { buildPatch, removeOgImage, resetPage, savePage, uploadOgImage } from "../actions";
import { indexingLabel, SitePagesTable } from "../SitePagesTable";
import type { ResolvedSitePage } from "@/lib/site-pages/resolve";

const props: SitePageFormProps = {
  pageKey: "about",
  label: "À propos",
  displayUrl: "https://x.test/a-propos",
  defaultTitle: "Titre défaut",
  defaultDescription: "Description défaut",
  initial: { title: "", description: "", noindex: false },
  ogImagePath: null,
  indexingClosed: false,
  canEdit: true,
};

describe("SitePageForm (rendu)", () => {
  it("éditeur : champs avec défaut en placeholder, maximums, boutons d'action", () => {
    const html = renderToStaticMarkup(<SitePageForm {...props} />);
    expect(html).not.toContain("<fieldset disabled");
    expect(html).toContain('placeholder="Titre défaut"');
    expect(html).toContain('maxLength="120"');
    expect(html).toContain('maxLength="320"');
    expect(html).toContain("Rétablir les valeurs par défaut");
    expect(html).toContain("Enregistrer");
    expect(html).toContain("Ne pas indexer cette page");
    expect(html).toContain("Aucune image");
  });

  it("lecture seule sans site_pages.update : champs désactivés, aucun bouton d'action", () => {
    const html = renderToStaticMarkup(<SitePageForm {...props} canEdit={false} />);
    expect(html).toContain("<fieldset disabled");
    expect(html).toContain("lecture seule");
    expect(html).not.toContain("Rétablir les valeurs par défaut");
    expect(html).not.toContain(">Enregistrer<");
  });

  it("environnement fermé : rappel, et image existante affichée", () => {
    const html = renderToStaticMarkup(<SitePageForm {...props} indexingClosed ogImagePath="/api/public/site-pages/about/og-image" />);
    expect(html).toContain("indexation est fermée");
    expect(html).toContain('src="/api/public/site-pages/about/og-image"');
    expect(html).toContain("Retirer l&#x27;image");
  });

  it("la saisie initiale alimente l'aperçu", () => {
    const html = renderToStaticMarkup(<SitePageForm {...props} initial={{ title: "Mon titre", description: "Ma desc", noindex: true }} />);
    expect(html).toContain("Mon titre");
    expect(html).toContain("Ma desc");
  });
});

describe("buildPatch", () => {
  const initial = { title: "A", description: "B", noindex: false };
  it("n'envoie que les champs modifiés", () => {
    expect(buildPatch(initial, initial)).toEqual({});
    expect(buildPatch(initial, { ...initial, title: " C " })).toEqual({ title: "C" });
    expect(buildPatch(initial, { title: "A", description: "", noindex: true })).toEqual({ description: "", noindex: true });
  });
  it("plafonne aux maximums", () => {
    const patch = buildPatch(initial, { ...initial, title: "t".repeat(500), description: "d".repeat(500) });
    expect(patch.title).toHaveLength(120);
    expect(patch.description).toHaveLength(320);
  });
});

describe("appels réseau", () => {
  const ok = () => vi.fn(async () => new Response("{}", { status: 200 }));

  it("PATCH avec les seuls champs modifiés", async () => {
    const fetchFn = ok();
    await savePage("about", { title: "X" }, fetchFn);
    expect(fetchFn).toHaveBeenCalledWith("/api/platform/pages/about", expect.objectContaining({ method: "PATCH", body: '{"title":"X"}' }));
  });

  it("une réponse en erreur est levée", async () => {
    const res = new Response("{}", { status: 422 });
    await expect(savePage("about", {}, vi.fn(async () => res))).rejects.toBe(res);
  });

  it("rétablir : confirmation puis DELETE, rien si refus", async () => {
    const fetchFn = ok();
    expect(await resetPage("about", () => false, fetchFn)).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
    const confirmFn = vi.fn(() => true);
    expect(await resetPage("about", confirmFn, fetchFn)).toBe(true);
    expect(confirmFn).toHaveBeenCalledOnce();
    expect(fetchFn).toHaveBeenCalledWith("/api/platform/pages/about", { method: "DELETE" });
  });

  it("image : POST multipart puis DELETE", async () => {
    const fetchFn = ok();
    await uploadOgImage("about", new File(["x"], "a.png", { type: "image/png" }), fetchFn);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/platform/pages/about/image");
    expect(init.method).toBe("POST");
    expect((init.body as FormData).get("file")).toBeInstanceOf(File);
    await removeOgImage("about", fetchFn);
    expect(fetchFn).toHaveBeenLastCalledWith("/api/platform/pages/about/image", { method: "DELETE" });
  });
});

describe("SitePagesTable", () => {
  const page = (over: Partial<ResolvedSitePage>): ResolvedSitePage => ({
    key: "about", path: "/a-propos", label: "À propos", title: "Titre", description: "d", ogImagePath: null,
    noindex: false, storedNoindex: false, titleIsDefault: true, descriptionIsDefault: true, updatedAt: null, updatedById: null, ...over,
  });

  it("libellés d'indexation", () => {
    expect(indexingLabel({ storedNoindex: false }, true)).toBe("Indexée");
    expect(indexingLabel({ storedNoindex: true }, true)).toBe("Non indexée");
    expect(indexingLabel({ storedNoindex: false }, false)).toBe("Fermée hors production");
  });

  it("liste les pages avec lien de modification et date", () => {
    const html = renderToStaticMarkup(
      <SitePagesTable indexingAllowed pages={[page({}), page({ key: "home", label: "Accueil", updatedAt: new Date("2026-12-04T10:00:00Z") })]} />,
    );
    expect(html).toContain('href="/platform/pages/about"');
    expect(html).toContain("Jamais");
    expect(html).toContain("4 déc. 2026, 11:00");
  });
});
