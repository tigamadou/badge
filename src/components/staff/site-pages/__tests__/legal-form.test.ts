import { describe, it, expect, vi } from "vitest";
import {
  buildPublishBody,
  canCancel,
  createDebouncer,
  createLatest,
  CHANGE_LABEL,
  defaultDay,
  effectiveAtFromDay,
  groupVariables,
  insertAtCursor,
  isDraftDirty,
  isDayAllowed,
  minDay,
  describePublication,
  MSG_DATE_REQUIRED,
  MSG_SAVE_FIRST,
  MSG_UPCOMING_EXISTS,
  publishBlocker,
  showAcceptances,
  STATUS_LABEL,
} from "../legal-form";

describe("libellés et annulation", () => {
  it("un libellé par statut et par type", () => {
    expect(STATUS_LABEL.CURRENT).toBe("En vigueur");
    expect(STATUS_LABEL.UPCOMING).toBe("À venir");
    expect(STATUS_LABEL.CANCELLED).toBe("Annulée");
    expect(STATUS_LABEL.PAST).toBe("Remplacée");
    expect(CHANGE_LABEL.INITIAL).toBe("Version initiale");
    expect(CHANGE_LABEL.MINOR).toBe("Correction mineure");
    expect(CHANGE_LABEL.MAJOR).toBe("Modification substantielle");
  });

  it("seule une version à venir est annulable, avec le droit de publier", () => {
    expect(canCancel({ status: "UPCOMING" }, true)).toBe(true);
    expect(canCancel({ status: "UPCOMING" }, false)).toBe(false);
    for (const status of ["CURRENT", "PAST", "CANCELLED"] as const) expect(canCancel({ status }, true)).toBe(false);
  });
});

describe("groupVariables", () => {
  it("quatre groupes dans l'ordre, valeur vide signalée", () => {
    const groups = groupVariables({ "editeur.denomination": "Acme", "editeur.forme": "  " });
    expect(groups.map((g) => g.title)).toEqual(["Éditeur", "Hébergeur", "Données personnelles", "Contact"]);
    const editeur = groups[0].variables;
    expect(editeur[0]).toMatchObject({ key: "editeur.denomination", value: "Acme", empty: false });
    expect(editeur[1]).toMatchObject({ key: "editeur.forme", empty: true });
    expect(groups[3].variables.every((v) => v.empty)).toBe(true);
  });
});

describe("insertAtCursor", () => {
  it("insère au curseur", () => {
    expect(insertAtCursor("ab", 1, 1, "{{x}}")).toEqual({ text: "a{{x}}b", caret: 6 });
  });
  it("remplace la sélection", () => {
    expect(insertAtCursor("abcd", 1, 3, "Z")).toEqual({ text: "aZd", caret: 2 });
  });
  it("borne la position hors du texte", () => {
    expect(insertAtCursor("ab", 9, 3, "Z")).toEqual({ text: "abZ", caret: 3 });
  });
});

describe("dates (fuseau du chantier, UTC+1)", () => {
  it("minimum = lendemain local, défaut = J+30", () => {
    const now = new Date("2026-12-07T10:00:00Z");
    expect(minDay(now)).toBe("2026-12-08");
    expect(defaultDay(now)).toBe("2027-01-06");
  });
  it("passage de mois", () => {
    const now = new Date("2026-01-31T10:00:00Z");
    expect(minDay(now)).toBe("2026-02-01");
    expect(defaultDay(now)).toBe("2026-03-02");
  });
  it("après minuit local mais avant minuit UTC, le jour local fait foi", () => {
    // 23h30 UTC le 7 = 00h30 le 8 à Porto-Novo
    const now = new Date("2026-12-07T23:30:00Z");
    expect(minDay(now)).toBe("2026-12-09");
  });
  it("jour saisi -> minuit local en ISO", () => {
    expect(effectiveAtFromDay("2026-12-08")).toBe("2026-12-07T23:00:00.000Z");
  });
  it("format ou date invalide -> null", () => {
    expect(effectiveAtFromDay("")).toBeNull();
    expect(effectiveAtFromDay("08/12/2026")).toBeNull();
    expect(effectiveAtFromDay("2026-02-31")).toBeNull();
  });
  it("jour autorisé seulement à partir du minimum", () => {
    const now = new Date("2026-12-07T10:00:00Z");
    expect(isDayAllowed("2026-12-08", now)).toBe(true);
    expect(isDayAllowed("2026-12-07", now)).toBe(false);
    expect(isDayAllowed("", now)).toBe(false);
  });
});

describe("buildPublishBody", () => {
  it("mineure : le type seul", () => {
    expect(buildPublishBody({ change: "MINOR", day: "2027-01-01", notifyByEmail: true, requiresAcceptance: true })).toEqual({ change: "MINOR" });
  });
  it("substantielle à accepter : date et e-mail forcé", () => {
    expect(buildPublishBody({ change: "MAJOR", day: "2026-12-08", notifyByEmail: false, requiresAcceptance: true })).toEqual({
      change: "MAJOR",
      effectiveAt: "2026-12-07T23:00:00.000Z",
      notifyByEmail: true,
    });
  });
  it("substantielle à accepter sans date valide : pas de date (le serveur applique J+30)", () => {
    expect(buildPublishBody({ change: "MAJOR", day: "", notifyByEmail: false, requiresAcceptance: true })).toEqual({
      change: "MAJOR",
      notifyByEmail: true,
    });
  });
  it("substantielle informative : e-mail de la case, pas de date", () => {
    expect(buildPublishBody({ change: "MAJOR", day: "2026-12-08", notifyByEmail: true, requiresAcceptance: false })).toEqual({ change: "MAJOR", notifyByEmail: true });
    expect(buildPublishBody({ change: "MAJOR", day: "2026-12-08", notifyByEmail: false, requiresAcceptance: false })).toEqual({ change: "MAJOR", notifyByEmail: false });
  });
});

describe("createLatest, createDebouncer, isDraftDirty", () => {
  it("seule la dernière requête compte", () => {
    const latest = createLatest();
    const a = latest.next();
    const b = latest.next();
    expect(latest.isLatest(a)).toBe(false);
    expect(latest.isLatest(b)).toBe(true);
  });

  it("anti-rebond : une seule exécution après le délai, annulable", () => {
    vi.useFakeTimers();
    try {
      const debouncer = createDebouncer(400);
      const task = vi.fn();
      debouncer.schedule(task);
      vi.advanceTimersByTime(300);
      debouncer.schedule(task);
      vi.advanceTimersByTime(300);
      expect(task).not.toHaveBeenCalled();
      vi.advanceTimersByTime(100);
      expect(task).toHaveBeenCalledTimes(1);
      debouncer.schedule(task);
      debouncer.cancel();
      vi.advanceTimersByTime(1000);
      expect(task).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("état modifié", () => {
    expect(isDraftDirty("a", "a")).toBe(false);
    expect(isDraftDirty("a", "b")).toBe(true);
  });
});

describe("publishBlocker et describePublication", () => {
  const now = new Date("2026-12-07T10:00:00Z");
  const base = { dirty: false, hasUpcoming: false, change: "MINOR" as const, requiresAcceptance: true, day: "", now };
  it("brouillon modifié, puis version à venir, puis date", () => {
    expect(publishBlocker({ ...base, dirty: true, hasUpcoming: true })).toBe(MSG_SAVE_FIRST);
    expect(publishBlocker({ ...base, hasUpcoming: true })).toBe(MSG_UPCOMING_EXISTS);
    expect(publishBlocker({ ...base, change: "MAJOR" })).toBe(MSG_DATE_REQUIRED);
    expect(publishBlocker({ ...base, change: "MAJOR", day: "2026-12-07" })).toBe(MSG_DATE_REQUIRED);
  });
  it("possible : mineure sans date, majeure datée, majeure informative sans date", () => {
    expect(publishBlocker(base)).toBeNull();
    expect(publishBlocker({ ...base, change: "MAJOR", day: "2026-12-08" })).toBeNull();
    expect(publishBlocker({ ...base, change: "MAJOR", requiresAcceptance: false })).toBeNull();
  });
  it("résumé de confirmation", () => {
    expect(describePublication({ change: "MINOR", day: "", notifyByEmail: false, requiresAcceptance: true })).toEqual({
      type: "Correction mineure", effective: "immédiate", emails: "aucun e-mail",
    });
    const major = describePublication({ change: "MAJOR", day: "2027-01-06", notifyByEmail: false, requiresAcceptance: true });
    expect(major.effective).toBe("le 06/01/2027");
    expect(major.emails).toContain("acceptation redemandée");
    expect(describePublication({ change: "MAJOR", day: "", notifyByEmail: false, requiresAcceptance: true }).effective).toBe("à la date choisie");
    expect(describePublication({ change: "MAJOR", day: "", notifyByEmail: true, requiresAcceptance: false }).emails).toBe("e-mail envoyé aux personnes concernées");
    expect(describePublication({ change: "MAJOR", day: "", notifyByEmail: false, requiresAcceptance: false }).emails).toBe("aucun e-mail");
  });
});

describe("showAcceptances", () => {
  it("exige un document à accepter et la permission", () => {
    expect(showAcceptances(true, true)).toBe(true);
    expect(showAcceptances(true, false)).toBe(false);
    expect(showAcceptances(false, true)).toBe(false);
  });
});
