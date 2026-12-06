import { describe, it, expect } from "vitest";
import { formatBeninDateTime, nextRunAt, periodStart, type ScheduleInput } from "../schedule";

const base: ScheduleInput = { frequency: "DAILY", hour: 2, weekday: 1, dayOfMonth: 1 };
const at = (s: string) => new Date(s);
const iso = (d: Date | null) => d?.toISOString() ?? null;

describe("schedule", () => {
  it("DISABLED vaut null", () => {
    const s = { ...base, frequency: "DISABLED" as const };
    expect(nextRunAt(s, at("2026-12-05T00:00:00Z"))).toBeNull();
    expect(periodStart(s, at("2026-12-05T00:00:00Z"))).toBeNull();
  });

  it("DAILY : avant l'heure, a l'instant exact, apres", () => {
    expect(iso(nextRunAt(base, at("2026-12-05T00:30:00Z")))).toBe("2026-12-05T01:00:00.000Z");
    expect(iso(periodStart(base, at("2026-12-05T00:30:00Z")))).toBe("2026-12-04T01:00:00.000Z");
    const exact = at("2026-12-05T01:00:00Z");
    expect(iso(periodStart(base, exact))).toBe("2026-12-05T01:00:00.000Z");
    expect(iso(nextRunAt(base, exact))).toBe("2026-12-06T01:00:00.000Z");
    expect(iso(nextRunAt(base, at("2026-12-05T23:30:00Z")))).toBe("2026-12-06T01:00:00.000Z");
  });

  it("DAILY heure 0 = 23:00 UTC la veille", () => {
    const s = { ...base, hour: 0 };
    expect(iso(nextRunAt(s, at("2026-12-05T12:00:00Z")))).toBe("2026-12-05T23:00:00.000Z");
    expect(iso(periodStart(s, at("2026-12-05T12:00:00Z")))).toBe("2026-12-04T23:00:00.000Z");
  });

  it("WEEKLY : meme jour avant/apres l'heure, dimanche, passage de semaine", () => {
    // 2026-12-07 est un lundi.
    const mon = { ...base, frequency: "WEEKLY" as const, weekday: 1 };
    expect(iso(nextRunAt(mon, at("2026-12-07T00:30:00Z")))).toBe("2026-12-07T01:00:00.000Z");
    expect(iso(periodStart(mon, at("2026-12-07T00:30:00Z")))).toBe("2026-11-30T01:00:00.000Z");
    expect(iso(nextRunAt(mon, at("2026-12-07T05:00:00Z")))).toBe("2026-12-14T01:00:00.000Z");
    expect(iso(periodStart(mon, at("2026-12-07T05:00:00Z")))).toBe("2026-12-07T01:00:00.000Z");
    const sun = { ...mon, weekday: 7 };
    expect(iso(nextRunAt(sun, at("2026-12-07T05:00:00Z")))).toBe("2026-12-13T01:00:00.000Z");
    expect(iso(periodStart(sun, at("2026-12-07T05:00:00Z")))).toBe("2026-12-06T01:00:00.000Z");
    // dimanche 13 apres l'heure, jour attendu lundi : passage de semaine
    expect(iso(nextRunAt(mon, at("2026-12-13T05:00:00Z")))).toBe("2026-12-14T01:00:00.000Z");
  });

  it("MONTHLY : jour 28, jour 1, passage de mois et d'annee, fevrier", () => {
    const m28 = { ...base, frequency: "MONTHLY" as const, dayOfMonth: 28 };
    expect(iso(nextRunAt(m28, at("2026-12-05T00:00:00Z")))).toBe("2026-12-28T01:00:00.000Z");
    expect(iso(periodStart(m28, at("2026-12-05T00:00:00Z")))).toBe("2026-11-28T01:00:00.000Z");
    expect(iso(nextRunAt(m28, at("2026-12-29T00:00:00Z")))).toBe("2027-01-28T01:00:00.000Z");
    const m1 = { ...m28, dayOfMonth: 1 };
    expect(iso(nextRunAt(m1, at("2026-12-05T00:00:00Z")))).toBe("2027-01-01T01:00:00.000Z");
    expect(iso(periodStart(m1, at("2027-01-01T00:30:00Z")))).toBe("2026-12-01T01:00:00.000Z");
    expect(iso(nextRunAt(m28, at("2027-02-10T00:00:00Z")))).toBe("2027-02-28T01:00:00.000Z");
    expect(iso(nextRunAt(m28, at("2027-02-28T05:00:00Z")))).toBe("2027-03-28T01:00:00.000Z");
  });

  it("proprietes : periodStart <= now < nextRunAt, echeances consecutives", () => {
    const settings: ScheduleInput[] = [
      base,
      { ...base, hour: 0 },
      { ...base, frequency: "WEEKLY", weekday: 3, hour: 23 },
      { ...base, frequency: "WEEKLY", weekday: 7 },
      { ...base, frequency: "MONTHLY", dayOfMonth: 15, hour: 12 },
      { ...base, frequency: "MONTHLY", dayOfMonth: 28 },
    ];
    for (const s of settings) {
      for (let t = Date.UTC(2026, 11, 20); t < Date.UTC(2027, 2, 5); t += 5 * 3_600_000 + 17 * 60_000) {
        const now = new Date(t);
        const start = periodStart(s, now)!;
        const next = nextRunAt(s, now)!;
        expect(start.getTime()).toBeLessThanOrEqual(now.getTime());
        expect(now.getTime()).toBeLessThan(next.getTime());
        expect(nextRunAt(s, start)!.getTime()).toBeGreaterThan(start.getTime());
        expect(periodStart(s, next)!.getTime()).toBe(next.getTime());
      }
    }
  });

  it("formatBeninDateTime", () => {
    expect(formatBeninDateTime(at("2026-12-04T23:30:00Z"))).toBe("5 décembre 2026 à 00:30");
    expect(formatBeninDateTime(at("2026-12-05T01:00:00Z"))).toBe("5 décembre 2026 à 02:00");
  });
});
