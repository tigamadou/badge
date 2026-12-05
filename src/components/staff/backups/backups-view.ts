import { formatBeninDateTime } from "@/lib/backups/schedule";
import type { PublicBackupSettings } from "@/lib/backups/settings";

// Vue passee aux cartes de /platform/backups : jamais le mot de passe FTP.
export type BackupsPageData = {
  settings: PublicBackupSettings;
  nextRunLabel: string | null;
  lastCheckLabel: string | null;
  canManage: boolean;
};

export function buildBackupsPageData(settings: PublicBackupSettings, canManage: boolean): BackupsPageData {
  return {
    settings,
    nextRunLabel: settings.nextRunAt ? formatBeninDateTime(new Date(settings.nextRunAt)) : null,
    lastCheckLabel: settings.lastCheckAt ? formatBeninDateTime(new Date(settings.lastCheckAt)) : null,
    canManage,
  };
}
