import { requirePlatformPage } from "../page-guard";
import { ensureBackupSettings, toPublicBackupSettings } from "@/lib/backups/settings";
import { buildBackupsPageData } from "@/components/staff/backups/backups-view";
import { FtpSettingsCard } from "@/components/staff/backups/FtpSettingsCard";
import { ScheduleCard } from "@/components/staff/backups/ScheduleCard";
import { BackupsSection } from "@/components/staff/backups/BackupsSection";
import { listBackups } from "@/lib/backups/list";
import { parseListPage } from "@/lib/list-query";
import { UrlPagination } from "@/components/ui/Pagination";

export const dynamic = "force-dynamic";

export default async function BackupsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { permissions } = await requirePlatformPage("backups.read", "/platform/backups");
  const row = await ensureBackupSettings();
  const data = buildBackupsPageData(toPublicBackupSettings(row), permissions.has("backups.manage"));
  const { page, pageSize } = parseListPage(await searchParams);
  const result = await listBackups({ page, pageSize });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-navy">Sauvegardes</h1>
        <p className="mt-0.5 text-sm text-slate-400">Serveur FTP, planification et sauvegardes de la plateforme</p>
      </div>
      <FtpSettingsCard data={data} />
      <ScheduleCard data={data} />
      <BackupsSection initial={result} canManage={data.canManage} ftpConfigured={data.settings.ftpConfigured} />
      <UrlPagination page={result.page} totalPages={result.totalPages} total={result.total} pageSize={result.pageSize} />
    </div>
  );
}
