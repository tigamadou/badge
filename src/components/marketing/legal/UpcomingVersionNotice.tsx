import Link from "next/link";
import { formatLegalDate } from "@/lib/legal/dates";

export function UpcomingVersionNotice({ number, effectiveAt, path }: { number: number; effectiveAt: Date; path: string }) {
  return (
    <p className="rounded-[10px] border border-line bg-mist px-4 py-3 text-[14px] text-slate-700">
      {`Une nouvelle version entre en vigueur le ${formatLegalDate(effectiveAt)}.`}{" "}
      <Link href={`${path}?version=${number}`} className="font-medium text-navy hover:underline">
        Consulter la version {number}
      </Link>
    </p>
  );
}
