// Execution d'une sauvegarde par le worker : reservation (SKIP LOCKED), dump, archive en flux vers le FTP,
// verification de la taille distante, essais, reprise des orphelines. Meme modele que print-sheets/run-generation.ts.
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Backup, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity-log";
import { BACKUP_BEAT_MS, BACKUP_MAX_ATTEMPTS, BACKUP_STALE_MS } from "@/lib/jobs/constants";
import { createBackupArchive } from "./archive";
import { dumpDatabase, parseDatabaseUrl, scrubSecrets } from "./dump";
import { connectBackupFtp, type BackupFtp } from "./ftp";
import { notifyBackupFailed } from "@/lib/notifications/triggers";
import { applyRetention } from "./retention";
import { getBackupSettings, isFtpConfigured } from "./settings";

export type RunDeps = {
  connectFtp: typeof connectBackupFtp;
  dump(opts: { outFile: string; tmpDir: string }): Promise<{ bytes: number }>;
  createArchive: typeof createBackupArchive;
  now(): Date;
  beatIntervalMs?: number;
  appVersion?: string;
  onFinalFailure?(backup: Backup): Promise<void>;
  afterSuccess?(backup: Backup, ftp: BackupFtp): Promise<void>;
};

export const ERROR_MAX = 2000;

export const defaultRunDeps: RunDeps = {
  connectFtp: connectBackupFtp,
  dump: (opts) => dumpDatabase(opts),
  createArchive: createBackupArchive,
  now: () => new Date(),
  async afterSuccess(_backup, ftp) {
    const settings = await getBackupSettings();
    await applyRetention(ftp, settings?.retention ?? 1, settings ? [settings.ftpPassword] : []);
  },
  onFinalFailure: (backup) => notifyBackupFailed(backup),
};

const pad = (n: number) => String(n).padStart(2, "0");

export function backupFileName(now: Date): string {
  const d = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}`;
  const t = `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
  return `badge-${d}-${t}.tar`;
}

// Reserve la plus ancienne sauvegarde PENDING ; SKIP LOCKED evite qu'un autre worker prenne la meme ligne.
// Le nom de fichier reste stable d'un essai a l'autre : l'essai suivant ecrase un fichier distant partiel.
export async function claimBackup(opts: { workerId: string; now: Date }): Promise<Backup | null> {
  const { workerId, now } = opts;
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; fileName: string | null }[]>`
      SELECT id, fileName FROM \`Backup\`
      WHERE status = 'PENDING'
      ORDER BY createdAt ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED`;
    if (rows.length === 0) return null;
    return tx.backup.update({
      where: { id: rows[0].id },
      data: {
        status: "RUNNING",
        lockedBy: workerId,
        heartbeatAt: now,
        startedAt: now,
        attempts: { increment: 1 },
        fileName: rows[0].fileName ?? backupFileName(now),
      },
    });
  });
}

class LockLostError extends Error {}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

function databasePassword(): string {
  try {
    return parseDatabaseUrl(process.env.DATABASE_URL as string).password;
  } catch {
    return "";
  }
}

async function notifyFinalFailure(
  backup: Backup,
  onFinalFailure: RunDeps["onFinalFailure"],
  secrets: string[],
): Promise<void> {
  try {
    await logActivity({ type: "BACKUP_FAILED", targetId: backup.id, details: { error: backup.error } });
    await onFinalFailure?.(backup);
  } catch (err) {
    console.error("[backups] notification d'échec non envoyée", scrubSecrets(message(err), secrets));
  }
}

export async function runBackup(
  id: string,
  workerId: string,
  deps: RunDeps = defaultRunDeps,
): Promise<"DONE" | "RETRY" | "FAILED" | "LOCK_LOST"> {
  const backup = await prisma.backup.findUnique({ where: { id } });
  if (!backup || backup.status !== "RUNNING" || backup.lockedBy !== workerId) return "LOCK_LOST";
  // `attempts` identifie la reservation en cours : un ancien run ne doit plus rien ecrire apres une reprise.
  const owned = { id, status: "RUNNING" as const, lockedBy: workerId, attempts: backup.attempts };
  const write = async (data: Prisma.BackupUncheckedUpdateManyInput) =>
    (await prisma.backup.updateMany({ where: owned, data })).count > 0;

  const fileName = backup.fileName ?? backupFileName(deps.now());
  const abort = new AbortController();
  let lockLostByBeat = false;
  const beat = setInterval(() => {
    // Async : une erreur transitoire (horloge, base) ne doit jamais remonter hors du minuteur.
    (async () => {
      if (!(await write({ heartbeatAt: deps.now() }))) {
        lockLostByBeat = true;
        abort.abort();
      }
    })().catch(() => {}); // le prochain battement reessaiera
  }, deps.beatIntervalMs ?? BACKUP_BEAT_MS);

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "badge-backup-"));
  const secrets: string[] = [databasePassword()];
  let ftp: BackupFtp | null = null;
  try {
    const settings = await getBackupSettings();
    if (!settings || !isFtpConfigured(settings)) throw new Error("serveur FTP non configuré");
    secrets.push(settings.ftpPassword);

    const dumpFile = path.join(tmpDir, "database.sql.gz");
    await deps.dump({ outFile: dumpFile, tmpDir });
    if (lockLostByBeat) throw new LockLostError();

    ftp = await deps.connectFtp(settings);
    // Fichier partiel d'un essai precedent.
    await ftp.remove(fileName);
    const { stream, result } = deps.createArchive({
      dumpFile,
      now: deps.now(),
      appVersion: deps.appVersion ?? process.env.npm_package_version ?? "unknown",
      signal: abort.signal,
    });
    stream.once("error", () => undefined); // l'erreur remonte par upload() et result
    let sent: number;
    try {
      sent = await ftp.upload(fileName, stream);
    } catch (err) {
      stream.destroy();
      await result.catch(() => undefined);
      throw err;
    }
    const { objectCount } = await result;
    const remote = await ftp.size(fileName);
    if (remote !== sent) {
      throw new Error(`taille distante incohérente (${remote ?? "absent"} octets au lieu de ${sent})`);
    }
    const done = await write({
      status: "DONE",
      sizeBytes: BigInt(sent),
      objectCount,
      finishedAt: deps.now(),
      error: null,
      lockedBy: null,
      heartbeatAt: null,
    });
    if (!done) return "LOCK_LOST";
    if (backup.trigger === "AUTO" && deps.afterSuccess) {
      // Secondaire : la sauvegarde est DONE, son echec ne change pas le resultat.
      try {
        const row = await prisma.backup.findUniqueOrThrow({ where: { id } });
        await deps.afterSuccess(row, ftp);
      } catch (err) {
        console.error("[backups] rétention non appliquée", scrubSecrets(message(err), secrets));
      }
    }
    return "DONE";
  } catch (err) {
    if (err instanceof LockLostError || lockLostByBeat) return "LOCK_LOST";
    const error = scrubSecrets(message(err), secrets).slice(0, ERROR_MAX);
    if (ftp) await ftp.remove(fileName).catch(() => undefined);
    if (backup.attempts < BACKUP_MAX_ATTEMPTS[backup.trigger]) {
      return (await write({ status: "PENDING", lockedBy: null, heartbeatAt: null, error })) ? "RETRY" : "LOCK_LOST";
    }
    if (!(await write({ status: "FAILED", error, finishedAt: deps.now(), lockedBy: null, heartbeatAt: null }))) {
      return "LOCK_LOST";
    }
    await notifyFinalFailure({ ...backup, status: "FAILED", error }, deps.onFinalFailure, secrets);
    return "FAILED";
  } finally {
    clearInterval(beat);
    await ftp?.close().catch(() => undefined);
    await rm(tmpDir, { recursive: true, force: true });
  }
}

// Arret propre du worker : rend la sauvegarde reservee sans consommer d'essai.
export async function releaseBackup(id: string, workerId: string): Promise<boolean> {
  const { count } = await prisma.backup.updateMany({
    where: { id, status: "RUNNING", lockedBy: workerId },
    data: { status: "PENDING", lockedBy: null, heartbeatAt: null, attempts: { decrement: 1 } },
  });
  return count > 0;
}

// RUNNING sans battement recent : PENDING tant qu'il reste des essais, sinon FAILED (et notification).
export async function recoverStaleBackups(
  now: Date,
  onFinalFailure: RunDeps["onFinalFailure"] = defaultRunDeps.onFinalFailure,
): Promise<number> {
  const stale = {
    status: "RUNNING" as const,
    heartbeatAt: { lt: new Date(now.getTime() - BACKUP_STALE_MS) },
  };
  let recovered = 0;
  for (const trigger of ["AUTO", "MANUAL"] as const) {
    const max = BACKUP_MAX_ATTEMPTS[trigger];
    const retried = await prisma.backup.updateMany({
      where: { ...stale, trigger, attempts: { lt: max } },
      data: { status: "PENDING", lockedBy: null, heartbeatAt: null },
    });
    recovered += retried.count;
    const exhausted = await prisma.backup.findMany({ where: { ...stale, trigger, attempts: { gte: max } } });
    for (const row of exhausted) {
      const error = "sauvegarde interrompue trop de fois";
      const { count } = await prisma.backup.updateMany({
        where: { id: row.id, ...stale },
        data: { status: "FAILED", lockedBy: null, heartbeatAt: null, error, finishedAt: now },
      });
      // count = 0 : la ligne a ete reprise entre-temps par un autre worker.
      if (count > 0) {
        recovered += 1;
        await notifyFinalFailure({ ...row, status: "FAILED", error, finishedAt: now }, onFinalFailure, []);
      }
    }
  }
  return recovered;
}
