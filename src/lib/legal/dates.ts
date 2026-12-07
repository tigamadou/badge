// Fuseau de tout le chantier (spec 47, A8) : UTC+1 sans changement d'heure. Fonctions pures, `now` passé par l'appelant.
export const LEGAL_TIME_ZONE = "Africa/Porto-Novo" as const;

const PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: LEGAL_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function localParts(date: Date) {
  const get = (type: string) => Number(PARTS.formatToParts(date).find((p) => p.type === type)!.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

// Minuit local du jour (année, mois, jour + `shiftDays`), exprimé en instant UTC.
function localMidnight(year: number, month: number, day: number, shiftDays = 0): Date {
  const naive = Date.UTC(year, month - 1, day + shiftDays);
  const p = localParts(new Date(naive));
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - naive;
  return new Date(naive - offset);
}

export function formatLegalDate(date: Date): string {
  const { year, month, day } = localParts(date);
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

export function startOfLegalDay(date: Date): Date {
  const { year, month, day } = localParts(date);
  return localMidnight(year, month, day);
}

export function minEffectiveAt(now: Date): Date {
  const { year, month, day } = localParts(now);
  return localMidnight(year, month, day, 1);
}

export function defaultEffectiveAt(now: Date): Date {
  const { year, month, day } = localParts(now);
  return localMidnight(year, month, day, 30);
}
