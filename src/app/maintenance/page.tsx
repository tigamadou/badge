import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { OPEN_STATE, readMaintenanceState } from "@/lib/maintenance-mode";
import { MaintenanceNotice } from "@/components/maintenance/MaintenanceNotice";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Site en maintenance",
  robots: { index: false, follow: false },
};

export default async function MaintenancePage() {
  // La page ne plante jamais : en cas d'echec de lecture, le texte par defaut s'affiche.
  const state = await readMaintenanceState(prisma).catch(() => OPEN_STATE);
  return <MaintenanceNotice message={state.message} />;
}
