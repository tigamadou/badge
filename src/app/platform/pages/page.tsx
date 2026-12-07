import { requirePlatformPage } from "../page-guard";
import { listDocumentOverview } from "@/lib/legal/publish";
import { listSitePages } from "@/lib/site-pages/resolve";
import { isIndexingAllowed } from "@/lib/site-pages/env";
import { SitePagesTable } from "@/components/staff/site-pages/SitePagesTable";
import { Alert } from "@/components/ui/Feedback";

export const dynamic = "force-dynamic";

export default async function PlatformPagesPage() {
  await requirePlatformPage("site_pages.read", "/platform/pages");
  const [pages, overview] = await Promise.all([listSitePages(), listDocumentOverview()]);
  const legal = Object.fromEntries(
    overview.map((d) => [d.key, { currentNumber: d.current?.number ?? null, upcomingNumber: d.upcoming?.number ?? null }]),
  );
  const indexingAllowed = isIndexingAllowed();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-navy">Pages publiques</h1>
        <p className="mt-0.5 text-sm text-slate-400">Référencement, partage et contenu des pages du site public</p>
      </div>
      {!indexingAllowed && (
        <Alert tone="warn">
          L&apos;indexation est fermée sur cet environnement : les moteurs de recherche n&apos;indexent rien, quels que
          soient les réglages des pages.
        </Alert>
      )}
      <SitePagesTable pages={pages} indexingAllowed={indexingAllowed} legal={legal} />
    </div>
  );
}
