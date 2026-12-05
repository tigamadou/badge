import { requirePlatformPage } from "../page-guard";
import { ensureBackupSettings, toPublicBackupSettings } from "@/lib/backups/settings";
import { buildBackupsPageData } from "@/components/staff/backups/backups-view";
import { FtpSettingsCard } from "@/components/staff/backups/FtpSettingsCard";
import { ScheduleCard } from "@/components/staff/backups/ScheduleCard";

export const dynamic = "force-dynamic";

export default async function BackupsPage() {
  const { permissions } = await requirePlatformPage("backups.read", "/platform/backups");
  const row = await ensureBackupSettings();
  const data = buildBackupsPageData(toPublicBackupSettings(row), permissions.has("backups.manage"));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-navy">Sauvegardes</h1>
        <p className="mt-0.5 text-sm text-slate-400">Serveur FTP, planification et sauvegardes de la plateforme</p>
      </div>
      <FtpSettingsCard data={data} />
      <ScheduleCard data={data} />
      {/* Bloc 3 : sauvegardes (lot sauvegardes-ecran) */}
    </div>
  );
}
