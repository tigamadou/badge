import Link from "next/link";
import { formatLegalDate } from "@/lib/legal/dates";
import type { LegalVersionStatus } from "./load-legal-page";

export function VersionBanner({
  status,
  number,
  effectiveAt,
  path,
}: {
  status: LegalVersionStatus;
  number: number;
  effectiveAt: Date;
  path: string;
}) {
  if (status === "current") return null;
  const tone = status === "cancelled" ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50";
  return (
    <p role="status" className={`rounded-[10px] border px-4 py-3 text-[14px] text-slate-800 ${tone}`}>
      {status === "cancelled" ? `La version ${number} a été annulée : elle n'est jamais entrée en vigueur.` : null}
      {status === "superseded" ? `La version ${number} n'est plus en vigueur.` : null}
      {status === "upcoming" ? `La version ${number} n'est pas encore en vigueur : elle le sera le ${formatLegalDate(effectiveAt)}.` : null}{" "}
      <Link href={path} className="font-medium text-navy hover:underline">
        Voir la version en vigueur
      </Link>
    </p>
  );
}
