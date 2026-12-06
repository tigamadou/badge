import type { LegalChangeType } from "@prisma/client";
import { getDb } from "./db";

// Fixtures des pages légales publiques : valeurs de variables dans PlatformSettings et versions
// créées par la spec. Tout est mémorisé pour que le nettoyage ne retire que ce que la spec a posé.
type SettingsSnapshot = Record<string, string> | null;

let previousSettings: SettingsSnapshot | undefined;
const createdVersionIds: string[] = [];

const DAY = 86_400_000;
export const daysFromNow = (days: number) => new Date(Date.now() + days * DAY);

export async function setLegalValues(values: Record<string, string>): Promise<void> {
  const db = getDb();
  const existing = await db.platformSettings.findUnique({ where: { id: "singleton" } });
  if (previousSettings === undefined) {
    previousSettings = existing
      ? Object.fromEntries(Object.keys(values).map((k) => [k, (existing as Record<string, unknown>)[k] as string]))
      : null;
  }
  await db.platformSettings.upsert({ where: { id: "singleton" }, create: { id: "singleton", ...values }, update: values });
}

export async function createLegalVersion(
  key: string,
  opts: { body: string; change?: LegalChangeType; effectiveAt: Date; cancelled?: boolean },
): Promise<number> {
  const db = getDb();
  const last = await db.legalDocumentVersion.aggregate({ where: { documentKey: key }, _max: { number: true } });
  const number = (last._max.number ?? 0) + 1;
  const row = await db.legalDocumentVersion.create({
    data: {
      documentKey: key,
      number,
      body: opts.body,
      change: opts.change ?? "MAJOR",
      publishedAt: new Date(Math.min(opts.effectiveAt.getTime(), Date.now())),
      effectiveAt: opts.effectiveAt,
      cancelledAt: opts.cancelled ? new Date() : null,
    },
  });
  createdVersionIds.push(row.id);
  return number;
}

export async function cleanupLegalVersions(): Promise<void> {
  const db = getDb();
  if (createdVersionIds.length > 0) {
    await db.legalDocumentVersion.deleteMany({ where: { id: { in: createdVersionIds } } });
    createdVersionIds.length = 0;
  }
  if (previousSettings !== undefined) {
    if (previousSettings) await db.platformSettings.update({ where: { id: "singleton" }, data: previousSettings });
    else await db.platformSettings.deleteMany({ where: { id: "singleton" } });
    previousSettings = undefined;
  }
}
