// Contrat « Execution » des sauvegardes : demande, suppression et creation planifiee.
import type { Backup, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity-log";
import { connectBackupFtp, type BackupFtp } from "./ftp";
import { getBackupSettings, isFtpConfigured, type BackupSettingsRow } from "./settings";
import { periodStart } from "./schedule";

export type BackupErrorCode = "BACKUP_IN_PROGRESS" | "FTP_NOT_CONFIGURED" | "BACKUP_NOT_FOUND";

export class BackupError extends Error {
  constructor(
    public readonly code: BackupErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "BackupError";
  }
}

const ACTIVE = ["PENDING", "RUNNING"] as const;

// Cree la ligne sous verrou de la ligne singleton des reglages : pas de doublon, meme avec deux workers.
async function createLocked(
  trigger: "AUTO" | "MANUAL",
  userId: string | undefined,
  soft: boolean,
  check: (tx: Prisma.TransactionClient, settings: BackupSettingsRow) => Promise<boolean>,
): Promise<Backup | null> {
  const backup = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`BackupSettings\` WHERE id = 'singleton' FOR UPDATE`;
    const settings = await tx.backupSettings.findUnique({ where: { id: "singleton" } });
    if (!settings || !isFtpConfigured(settings)) {
      if (soft) return null;
      throw new BackupError("FTP_NOT_CONFIGURED", "Le serveur FTP n'est pas configuré.");
    }
    if (!(await check(tx, settings))) return null;
    if (await tx.backup.findFirst({ where: { status: { in: [...ACTIVE] } }, select: { id: true } })) {
      if (soft) return null;
      throw new BackupError("BACKUP_IN_PROGRESS", "Une sauvegarde est déjà en attente ou en cours.");
    }
    return tx.backup.create({
      data: { trigger, status: "PENDING", createdById: userId ?? null, attempts: 0 },
    });
  });
  if (backup) {
    await logActivity({ type: "BACKUP_REQUESTED", userId, targetId: backup.id, details: { trigger } });
  }
  return backup;
}

export async function requestBackup(input: { trigger: "AUTO" | "MANUAL"; userId?: string }): Promise<Backup> {
  const backup = await createLocked(input.trigger, input.userId, false, async () => true);
  return backup as Backup;
}

// Sauvegarde AUTO due a `now` ; null si rien a creer (jamais d'erreur metier : le worker reessaie a la minute).
// Reglages absents, FTP non configure, planification desactivee, periode deja couverte ou sauvegarde en cours : null.
export function requestScheduledBackup(now: Date): Promise<Backup | null> {
  return createLocked("AUTO", undefined, true, async (tx, settings) => {
    const start = periodStart(settings, now);
    if (!start) return false;
    const existing = await tx.backup.findFirst({
      where: { trigger: "AUTO", createdAt: { gte: start } },
      select: { id: true },
    });
    return !existing;
  });
}

// Supprime le fichier distant (absent toleré) puis la ligne ; une erreur FTP laisse la ligne.
export async function removeBackupRecord(backup: Backup, ftp: BackupFtp | null): Promise<void> {
  if (backup.fileName && backup.status === "DONE" && ftp) {
    if ((await ftp.size(backup.fileName)) !== null) await ftp.remove(backup.fileName);
  }
  await prisma.backup.delete({ where: { id: backup.id } });
}

export async function deleteBackup(id: string): Promise<void> {
  const backup = await prisma.backup.findUnique({ where: { id } });
  if (!backup) throw new BackupError("BACKUP_NOT_FOUND", "Sauvegarde introuvable.");
  if (backup.status === "PENDING" || backup.status === "RUNNING") {
    throw new BackupError("BACKUP_IN_PROGRESS", "La sauvegarde est en attente ou en cours.");
  }
  const needsRemote = !!backup.fileName && backup.status === "DONE";
  if (!needsRemote) {
    await removeBackupRecord(backup, null);
    return;
  }
  const settings = await getBackupSettings();
  if (!settings || !isFtpConfigured(settings)) {
    throw new BackupError("FTP_NOT_CONFIGURED", "Le serveur FTP n'est pas configuré.");
  }
  const ftp = await connectBackupFtp(settings);
  try {
    await removeBackupRecord(backup, ftp);
  } finally {
    await ftp.close();
  }
}
