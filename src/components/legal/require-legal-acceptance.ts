import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { acceptanceUrl, getAcceptanceStatus, type AcceptanceStatus } from "@/lib/legal/acceptance";

/**
 * Appelée uniquement par les layouts `/account`, `/org/[orgId]`, `/event/[eventId]` (jamais par un middleware ni une
 * route API). Redirige vers l'écran d'acceptation si une version exigée n'est pas acceptée ; sinon renvoie le statut
 * pour les bandeaux.
 */
export async function requireLegalAcceptance(input: {
  userId: string;
  fallbackPath: string;
}): Promise<AcceptanceStatus> {
  const status = await getAcceptanceStatus(input.userId);
  if (status.blocking.length > 0) {
    const pathname = (await headers()).get("x-pathname") ?? input.fallbackPath;
    redirect(acceptanceUrl(pathname));
  }
  return status;
}
