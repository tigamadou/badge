import { formatLegalDate } from "@/lib/legal/dates";
import type { LegalVersionStatus } from "./load-legal-page";

export function VersionLine({ number, status, effectiveAt }: { number: number; status: LegalVersionStatus; effectiveAt: Date }) {
  const date = formatLegalDate(effectiveAt);
  if (status === "cancelled") return <>{`Version ${number} — annulée`}</>;
  if (status === "upcoming") return <>{`Version ${number} — entre en vigueur le ${date}`}</>;
  return <>{`Version ${number} — en vigueur depuis le ${date}`}</>;
}
