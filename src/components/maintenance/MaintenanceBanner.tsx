import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readMaintenanceState } from "@/lib/maintenance-mode";
import { loadUserContext } from "@/lib/user-context";
import { hasPermission } from "@/lib/permissions";

// Bandeau des espaces connectés quand le site est fermé aux non-staff. Rien si la maintenance
// est inactive ou si l'état est illisible. Le lien de réglage n'apparaît qu'avec le droit.
export async function MaintenanceBanner() {
  let enabled = false;
  try {
    enabled = (await readMaintenanceState(prisma)).enabled;
  } catch {
    return null;
  }
  if (!enabled) return null;

  let canEdit = false;
  const session = await getServerSession(authOptions);
  if (session?.user?.id) {
    const ctx = await loadUserContext(session.user.id);
    canEdit = !!ctx && hasPermission(ctx, "settings.maintenance.update", { kind: "platform" });
  }

  return (
    <div role="status" className="bg-gold px-4 py-1.5 text-xs font-medium text-navy sm:px-5 sm:py-2">
      <strong className="font-semibold">Mode maintenance activé</strong>
      <span> — le site est fermé aux non-staff</span>
      {canEdit && (
        <>
          {" "}
          <Link href="/platform/settings?tab=maintenance" className="font-semibold underline">
            Régler
          </Link>
        </>
      )}
    </div>
  );
}
