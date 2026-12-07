import type { AcceptanceStatus } from "@/lib/legal/acceptance";
import { formatLegalDate } from "@/lib/legal/dates";
import { UpcomingTermsBanner } from "./UpcomingTermsBanner";

/** Bandeaux des espaces connectés : organisation en attente d'un propriétaire, puis version à venir. */
export function LegalBanners({ status, orgId }: { status: AcceptanceStatus; orgId?: string }) {
  const waiting = orgId ? status.waitingOrgs.filter((o) => o.orgId === orgId) : [];
  const upcoming = status.upcoming
    .filter((p) => p.orgId === null || p.orgId === orgId)
    .map((p) => ({
      versionId: p.versionId,
      orgId: p.orgId,
      orgName: p.orgName,
      effectiveLabel: formatLegalDate(p.effectiveAt),
    }));
  if (waiting.length === 0 && upcoming.length === 0) return null;

  return (
    <>
      {waiting.map((org) => (
        <div
          key={org.orgId}
          role="status"
          className="mb-4 rounded-lg bg-gold px-4 py-1.5 text-xs font-medium text-navy sm:py-2"
        >
          Les conditions de service doivent être acceptées par un propriétaire de {org.orgName}.
        </div>
      ))}
      {upcoming.length > 0 ? <UpcomingTermsBanner items={upcoming} /> : null}
    </>
  );
}
