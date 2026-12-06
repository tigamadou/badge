import { describe, it, expect } from "vitest";
import {
  LEGAL_TIME_ZONE,
  defaultEffectiveAt,
  formatLegalDate,
  minEffectiveAt,
  startOfLegalDay,
} from "@/lib/legal/dates";

// Africa/Porto-Novo = UTC+1 sans changement d'heure.
describe("dates légales", () => {
  it("fixe le fuseau", () => {
    expect(LEGAL_TIME_ZONE).toBe("Africa/Porto-Novo");
  });

  it("formate JJ/MM/AAAA dans le fuseau, y compris près de minuit UTC", () => {
    expect(formatLegalDate(new Date("2026-12-06T10:00:00Z"))).toBe("06/12/2026");
    expect(formatLegalDate(new Date("2026-12-06T22:59:59Z"))).toBe("06/12/2026");
    expect(formatLegalDate(new Date("2026-12-06T23:00:00Z"))).toBe("07/12/2026");
    expect(formatLegalDate(new Date("2026-01-01T00:30:00Z"))).toBe("01/01/2026");
  });

  it("startOfLegalDay renvoie minuit local du jour", () => {
    expect(startOfLegalDay(new Date("2026-12-06T10:00:00Z")).toISOString()).toBe("2026-12-05T23:00:00.000Z");
    expect(startOfLegalDay(new Date("2026-12-06T23:30:00Z")).toISOString()).toBe("2026-12-06T23:00:00.000Z");
  });

  it("minEffectiveAt : minuit local du lendemain, identique à 23 h 59 et 00 h 00 locales", () => {
    const expected = "2026-12-06T23:00:00.000Z";
    expect(minEffectiveAt(new Date("2026-12-05T23:00:00Z")).toISOString()).toBe(expected); // 00:00 local
    expect(minEffectiveAt(new Date("2026-12-06T22:59:00Z")).toISOString()).toBe(expected); // 23:59 local
  });

  it("defaultEffectiveAt : minuit local à J+30 (franchit les fins de mois et d'année)", () => {
    expect(defaultEffectiveAt(new Date("2026-12-06T10:00:00Z")).toISOString()).toBe("2027-01-04T23:00:00.000Z");
    expect(defaultEffectiveAt(new Date("2026-01-15T10:00:00Z")).toISOString()).toBe("2026-02-13T23:00:00.000Z");
  });
});
