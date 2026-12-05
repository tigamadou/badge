import type { BackupFrequency, BackupSettings, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { nextRunAt } from "./schedule";

export type BackupSettingsRow = BackupSettings;

const SINGLETON = "singleton";
export const LAST_CHECK_ERROR_MAX = 500;

// Champs dont le changement invalide le dernier test de connexion.
const CONNECTION_FIELDS = ["ftpHost", "ftpPort", "ftpSecure", "ftpUser", "ftpPassword", "ftpDirectory"] as const;

export type BackupSettingsPatch = Partial<
  Pick<
    BackupSettings,
    | "ftpHost"
    | "ftpPort"
    | "ftpSecure"
    | "ftpUser"
    | "ftpPassword"
    | "ftpDirectory"
    | "frequency"
    | "hour"
    | "weekday"
    | "dayOfMonth"
    | "retention"
  >
>;

export type PublicBackupSettings = {
  ftpHost: string;
  ftpPort: number;
  ftpSecure: boolean;
  ftpUser: string;
  ftpPasswordSet: boolean;
  ftpDirectory: string;
  ftpConfigured: boolean;
  frequency: BackupFrequency;
  hour: number;
  weekday: number;
  dayOfMonth: number;
  retention: number;
  lastCheckAt: string | null;
  lastCheckOk: boolean | null;
  lastCheckError: string | null;
  nextRunAt: string | null;
};

// Avec le mot de passe : ne jamais renvoyer cette ligne telle quelle (voir toPublicBackupSettings).
export function getBackupSettings(): Promise<BackupSettingsRow | null> {
  return prisma.backupSettings.findUnique({ where: { id: SINGLETON } });
}

export function isFtpConfigured(settings: BackupSettingsRow | null): boolean {
  return !!settings && settings.ftpHost !== "" && settings.ftpUser !== "" && settings.ftpPassword !== "";
}

export function ensureBackupSettings(): Promise<BackupSettingsRow> {
  return prisma.backupSettings.upsert({ where: { id: SINGLETON }, create: { id: SINGLETON }, update: {} });
}

export function toPublicBackupSettings(row: BackupSettingsRow, now: Date = new Date()): PublicBackupSettings {
  return {
    ftpHost: row.ftpHost,
    ftpPort: row.ftpPort,
    ftpSecure: row.ftpSecure,
    ftpUser: row.ftpUser,
    ftpPasswordSet: row.ftpPassword !== "",
    ftpDirectory: row.ftpDirectory,
    ftpConfigured: isFtpConfigured(row),
    frequency: row.frequency,
    hour: row.hour,
    weekday: row.weekday,
    dayOfMonth: row.dayOfMonth,
    retention: row.retention,
    lastCheckAt: row.lastCheckAt?.toISOString() ?? null,
    lastCheckOk: row.lastCheckOk,
    lastCheckError: row.lastCheckError,
    nextRunAt: nextRunAt(row, now)?.toISOString() ?? null,
  };
}

export async function updateBackupSettings(
  patch: BackupSettingsPatch,
): Promise<{ row: BackupSettingsRow; changedFields: string[]; ftpPasswordChanged: boolean }> {
  const current = await ensureBackupSettings();
  const { ftpPassword, ...rest } = patch;
  const data: Prisma.BackupSettingsUpdateInput = { ...rest };
  // Mot de passe vide ou absent : valeur conservee.
  const ftpPasswordChanged = ftpPassword !== undefined && ftpPassword !== "";
  if (ftpPasswordChanged) data.ftpPassword = ftpPassword;

  const connectionChanged = CONNECTION_FIELDS.some(
    (k) => k in data && data[k] !== current[k],
  );
  if (connectionChanged) {
    data.lastCheckAt = null;
    data.lastCheckOk = null;
    data.lastCheckError = null;
  }
  const row = await prisma.backupSettings.update({ where: { id: SINGLETON }, data });
  return { row, changedFields: Object.keys(patch), ftpPasswordChanged };
}

export async function recordFtpCheck(
  result: { ok: boolean; error: string | null },
  now: Date = new Date(),
): Promise<BackupSettingsRow> {
  await ensureBackupSettings();
  return prisma.backupSettings.update({
    where: { id: SINGLETON },
    data: {
      lastCheckAt: now,
      lastCheckOk: result.ok,
      lastCheckError: result.error === null ? null : result.error.slice(0, LAST_CHECK_ERROR_MAX),
    },
  });
}
