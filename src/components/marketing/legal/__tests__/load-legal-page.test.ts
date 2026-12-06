import { describe, it, expect, vi, beforeEach } from "vitest";
import { fillLegalSettings, makeLegalVersion, seedFactories } from "@/test/factories";

const failure = vi.hoisted(() => ({ current: false, values: false }));
vi.mock("@/lib/legal/variables", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/legal/variables")>();
  return {
    ...original,
    loadLegalValues: () => {
      if (failure.values) throw new Error("réglages illisibles");
      return original.loadLegalValues();
    },
  };
});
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

import { loadLegalPage, parseVersionParam, versionStatus } from "../load-legal-page";

const now = new Date("2026-12-06T12:00:00Z");
const past = new Date("2026-12-01T00:00:00Z");
const older = new Date("2026-11-01T00:00:00Z");
const future = new Date("2026-12-20T00:00:00Z");

beforeEach(() => {
  seedFactories(47);
  failure.current = false;
  failure.values = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("parseVersionParam", () => {
  it("absent → null ; entier strict positif → nombre ; sinon invalid", () => {
    expect(parseVersionParam(undefined)).toBeNull();
    expect(parseVersionParam("3")).toBe(3);
    for (const bad of ["0", "abc", "1.5", "-1", "01", "1234567", "", ["1", "2"]]) {
      expect(parseVersionParam(bad)).toBe("invalid");
    }
  });
});

describe("versionStatus", () => {
  it("déduit le statut", () => {
    const base = { number: 2, effectiveAt: past, cancelledAt: null };
    expect(versionStatus(base, 2, now)).toBe("current");
    expect(versionStatus({ ...base, number: 1 }, 2, now)).toBe("superseded");
    expect(versionStatus({ ...base, effectiveAt: future }, 1, now)).toBe("upcoming");
    expect(versionStatus({ ...base, cancelledAt: past }, 1, now)).toBe("cancelled");
    expect(versionStatus({ ...base, cancelledAt: past, effectiveAt: future }, 1, now)).toBe("cancelled");
  });
});

describe("loadLegalPage", () => {
  it("affiche la version en vigueur, variables résolues", async () => {
    await fillLegalSettings({ editeurDenomination: "Acme" });
    await makeLegalVersion("legal-notice", { number: 1, body: "Éditeur : {{editeur.denomination}}", effectiveAt: past });
    const page = await loadLegalPage("legal-notice", undefined, now);
    expect(page.kind).toBe("document");
    if (page.kind !== "document") return;
    expect(page.number).toBe(1);
    expect(page.status).toBe("current");
    expect(page.currentNumber).toBe(1);
    expect(page.html).toContain("Éditeur : Acme");
    expect(page.html).not.toContain("{{");
    expect(page.upcoming).toBeNull();
  });

  it("variable vide : [non renseigné], pas de repli", async () => {
    await fillLegalSettings({ editeurRccm: "  " });
    await makeLegalVersion("legal-notice", { body: "RCCM : {{editeur.rccm}}", effectiveAt: past });
    const page = await loadLegalPage("legal-notice", undefined, now);
    expect(page.kind).toBe("document");
    if (page.kind === "document") expect(page.html).toContain("[non renseigné]");
  });

  it("variable inconnue : repli", async () => {
    await makeLegalVersion("legal-notice", { body: "{{inconnue.truc}}", effectiveAt: past });
    expect(await loadLegalPage("legal-notice", undefined, now)).toEqual({ kind: "unavailable" });
  });

  it("version à venir renseignée, absente une fois passée", async () => {
    await makeLegalVersion("privacy", { number: 1, effectiveAt: past });
    await makeLegalVersion("privacy", { number: 2, effectiveAt: future });
    const before = await loadLegalPage("privacy", undefined, now);
    if (before.kind !== "document") throw new Error("attendu : document");
    expect(before.upcoming).toEqual({ number: 2, effectiveAt: future });
    const after = await loadLegalPage("privacy", undefined, new Date("2026-12-21T00:00:00Z"));
    if (after.kind !== "document") throw new Error("attendu : document");
    expect(after.number).toBe(2);
    expect(after.upcoming).toBeNull();
  });

  it("?version : ancienne, annulée, à venir", async () => {
    await makeLegalVersion("terms", { number: 1, effectiveAt: older });
    await makeLegalVersion("terms", { number: 2, effectiveAt: past });
    await makeLegalVersion("terms", { number: 3, effectiveAt: past, cancelledAt: past });
    await makeLegalVersion("terms", { number: 4, effectiveAt: future });

    const byDefault = await loadLegalPage("terms", undefined, now);
    if (byDefault.kind !== "document") throw new Error("attendu : document");
    expect(byDefault.number).toBe(2);

    const old = await loadLegalPage("terms", "1", now);
    const cancelled = await loadLegalPage("terms", "3", now);
    const upcoming = await loadLegalPage("terms", "4", now);
    expect([old, cancelled, upcoming].map((p) => (p.kind === "document" ? p.status : p.kind))).toEqual([
      "superseded",
      "cancelled",
      "upcoming",
    ]);
    if (upcoming.kind === "document") expect(upcoming.upcoming).toBeNull();
    if (old.kind === "document") expect(old.upcoming?.number).toBe(4);
  });

  it("historique décroissant avec statuts", async () => {
    await makeLegalVersion("cookies", { number: 1, effectiveAt: older, change: "INITIAL" });
    await makeLegalVersion("cookies", { number: 2, effectiveAt: past });
    const page = await loadLegalPage("cookies", undefined, now);
    if (page.kind !== "document") throw new Error("attendu : document");
    expect(page.history.map((h) => [h.number, h.status, h.change])).toEqual([
      [2, "current", "MAJOR"],
      [1, "superseded", "INITIAL"],
    ]);
  });

  it("not-found : paramètre mal formé ou numéro inexistant", async () => {
    await makeLegalVersion("cookies", { effectiveAt: past });
    for (const bad of ["0", "abc", "1.5", ["1", "2"], "9999"]) {
      expect(await loadLegalPage("cookies", bad, now)).toEqual({ kind: "not-found" });
    }
  });

  it("unavailable : aucune version en vigueur", async () => {
    expect(await loadLegalPage("service-terms", undefined, now)).toEqual({ kind: "unavailable" });
    await makeLegalVersion("service-terms", { effectiveAt: future });
    expect(await loadLegalPage("service-terms", undefined, now)).toEqual({ kind: "unavailable" });
  });

  it("unavailable : une version annulée n'est jamais choisie par défaut", async () => {
    await makeLegalVersion("service-terms", { effectiveAt: past, cancelledAt: past });
    expect(await loadLegalPage("service-terms", undefined, now)).toEqual({ kind: "unavailable" });
  });

  it("neutralise script et lien javascript:", async () => {
    await makeLegalVersion("legal-notice", { body: "<script>alert(1)</script>\n\n[x](javascript:alert(1))", effectiveAt: past });
    const page = await loadLegalPage("legal-notice", undefined, now);
    if (page.kind !== "document") throw new Error("attendu : document");
    expect(page.html).not.toContain("<script");
    expect(page.html).not.toMatch(/href="?javascript:/i);
  });

  it("unavailable : panne de lecture, sans exception", async () => {
    failure.current = true;
    expect(await loadLegalPage("privacy", undefined, now)).toEqual({ kind: "unavailable" });
    expect(console.error).toHaveBeenCalled();
  });

  it("unavailable : réglages illisibles", async () => {
    await makeLegalVersion("privacy", { effectiveAt: past });
    failure.values = true;
    expect(await loadLegalPage("privacy", undefined, now)).toEqual({ kind: "unavailable" });
  });
});
