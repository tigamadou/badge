// Retention des sauvegardes automatiques et purge des echecs anciens.
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity-log";
import { BACKUP_FAILED_RETENTION_MS } from "@/lib/jobs/constants";
import { removeBackupRecord } from "./backups";
import type { BackupFtp } from "./ftp";
import { scrubSecrets } from "./dump";

// Garde les `retention` AUTO DONE les plus recentes (au moins 1) ; jamais une MANUAL.
// Une suppression qui echoue laisse la ligne (nouvel essai a la prochaine sauvegarde).
export async function applyRetention(
  ftp: BackupFtp,
  retention: number,
  secrets: string[] = [],
): Promise<{ deleted: number; failed: number }> {
  const keep = Math.max(1, retention);
  const excess = await prisma.backup.findMany({
    where: { trigger: "AUTO", status: "DONE" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: keep,
  });
  let deleted = 0;
  let failed = 0;
  for (const backup of excess) {
    try {
      await removeBackupRecord(backup, ftp);
      deleted += 1;
      await logActivity({ type: "BACKUP_DELETED", targetId: backup.id, details: { reason: "retention" } });
    } catch (err) {
      failed += 1;
      console.error(
        "[backups] suppression par rétention impossible",
        scrubSecrets(err instanceof Error ? err.message : String(err), secrets),
      );
    }
  }
  return { deleted, failed };
}

// Lignes FAILED de plus de 30 jours (aucun fichier distant).
export async function purgeFailedBackups(now: Date): Promise<number> {
  const limit = new Date(now.getTime() - BACKUP_FAILED_RETENTION_MS);
  const { count } = await prisma.backup.deleteMany({
    where: {
      status: "FAILED",
      OR: [{ finishedAt: { lt: limit } }, { finishedAt: null, createdAt: { lt: limit } }],
    },
  });
  return count;
}
