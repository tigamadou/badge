import type { BackupListResult, BackupRow } from "@/lib/backups/list";

export const BACKUP_REFRESH_INTERVAL_MS = 5000;

export const isBackupActive = (row: Pick<BackupRow, "status">): boolean =>
  row.status === "PENDING" || row.status === "RUNNING";

export const hasActiveBackup = (rows: Pick<BackupRow, "status">[]): boolean => rows.some(isBackupActive);

// null si la lecture echoue : le prochain tick reessaie.
export async function fetchBackupsPage(
  page: number,
  pageSize: number,
  fetchImpl: typeof fetch = fetch,
): Promise<BackupListResult | null> {
  try {
    const res = await fetchImpl(`/api/platform/backups?page=${page}&pageSize=${pageSize}`);
    return res.ok ? ((await res.json()) as BackupListResult) : null;
  } catch {
    return null;
  }
}
