import type { BackupSettings } from "@prisma/client";

// Africa/Porto-Novo est UTC+1 toute l'annee, sans heure d'ete : un decalage fixe suffit.
export const BENIN_UTC_OFFSET_MS = 3_600_000;
const DAY_MS = 86_400_000;

export type ScheduleInput = Pick<BackupSettings, "frequency" | "hour" | "weekday" | "dayOfMonth">;

// Echeances encadrant `now`, en « heure murale » du Benin (UTC fictif) puis ramenees en vrai UTC.
function window(settings: ScheduleInput, now: Date): { start: Date; next: Date } | null {
  if (settings.frequency === "DISABLED") return null;
  const wall = new Date(now.getTime() + BENIN_UTC_OFFSET_MS);
  const y = wall.getUTCFullYear();
  const m = wall.getUTCMonth();
  const d = wall.getUTCDate();
  const { hour } = settings;
  let start: number;
  let next: number;
  if (settings.frequency === "DAILY") {
    const c = Date.UTC(y, m, d, hour);
    [start, next] = c <= wall.getTime() ? [c, c + DAY_MS] : [c - DAY_MS, c];
  } else if (settings.frequency === "WEEKLY") {
    const isoToday = ((wall.getUTCDay() + 6) % 7) + 1;
    const c = Date.UTC(y, m, d + settings.weekday - isoToday, hour);
    [start, next] = c <= wall.getTime() ? [c, c + 7 * DAY_MS] : [c - 7 * DAY_MS, c];
  } else {
    const c = Date.UTC(y, m, settings.dayOfMonth, hour);
    [start, next] =
      c <= wall.getTime()
        ? [c, Date.UTC(y, m + 1, settings.dayOfMonth, hour)]
        : [Date.UTC(y, m - 1, settings.dayOfMonth, hour), c];
  }
  return { start: new Date(start - BENIN_UTC_OFFSET_MS), next: new Date(next - BENIN_UTC_OFFSET_MS) };
}

// Premiere echeance strictement posterieure a `now` ; null si la planification est desactivee.
export function nextRunAt(settings: ScheduleInput, now: Date): Date | null {
  return window(settings, now)?.next ?? null;
}

// Derniere echeance <= `now` ; null si la planification est desactivee.
export function periodStart(settings: ScheduleInput, now: Date): Date | null {
  return window(settings, now)?.start ?? null;
}

const BENIN_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Africa/Porto-Novo",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// Ex. « 5 décembre 2026 à 02:00 » (heure du Bénin).
export function formatBeninDateTime(date: Date): string {
  const parts = Object.fromEntries(BENIN_FORMAT.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.day} ${parts.month} ${parts.year} à ${parts.hour}:${parts.minute}`;
}
