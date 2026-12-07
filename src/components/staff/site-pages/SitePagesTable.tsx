import Link from "next/link";
import type { ResolvedSitePage } from "@/lib/site-pages/resolve";

export function indexingLabel(page: Pick<ResolvedSitePage, "storedNoindex">, indexingAllowed: boolean): string {
  if (!indexingAllowed) return "Fermée hors production";
  return page.storedNoindex ? "Non indexée" : "Indexée";
}

/** Versions d'un document légal affichées dans la colonne « Contenu » (absent = page sans contenu éditable). */
export type LegalVersions = { currentNumber: number | null; upcomingNumber: number | null };

export function contentLabel(legal: LegalVersions | undefined): string {
  if (!legal) return "—";
  const parts = [legal.currentNumber ? `Version ${legal.currentNumber}` : "Aucune version"];
  if (legal.upcomingNumber) parts.push(`Version ${legal.upcomingNumber} à venir`);
  return parts.join(" · ");
}

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Porto-Novo" });
const modified = (date: Date | null) => (date ? dateFormat.format(date) : "Jamais");

export function SitePagesTable({
  pages,
  indexingAllowed,
  legal = {},
}: {
  pages: ResolvedSitePage[];
  indexingAllowed: boolean;
  legal?: Record<string, LegalVersions>;
}) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white xl:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-navy text-left text-xs uppercase tracking-wider text-white">
              <th className="px-4 py-3 font-semibold">Page</th>
              <th className="px-4 py-3 font-semibold">Chemin</th>
              <th className="px-4 py-3 font-semibold">Titre</th>
              <th className="px-4 py-3 font-semibold">Indexation</th>
              <th className="px-4 py-3 font-semibold">Contenu</th>
              <th className="px-4 py-3 font-semibold">Dernière modification</th>
              <th className="px-4 py-3 font-semibold">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {pages.map((page) => (
              <tr key={page.key} className="border-b border-slate-100 hover:bg-mist">
                <td className="px-4 py-3 font-medium text-navy">{page.label}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{page.path}</td>
                <td className="max-w-[14rem] truncate px-4 py-3 text-slate-700" title={page.title}>{page.title}</td>
                <td className="whitespace-nowrap px-4 py-3">{indexingLabel(page, indexingAllowed)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-700">{contentLabel(legal[page.key])}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">{modified(page.updatedAt)}</td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/platform/pages/${page.key}`} className="text-[13px] font-medium text-navy hover:underline">
                    Modifier<span className="sr-only"> {page.label}</span>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 xl:hidden">
        {pageCards(pages, indexingAllowed, legal)}
      </ul>
    </>
  );
}

function pageCards(pages: ResolvedSitePage[], indexingAllowed: boolean, legal: Record<string, LegalVersions>) {
  return pages.map((page) => (
    <li key={page.key} className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-navy">{page.label}</p>
          <p className="text-xs text-slate-500">{page.path}</p>
        </div>
        <span className="flex-none text-xs text-slate-500">{indexingLabel(page, indexingAllowed)}</span>
      </div>
      <p className="mt-2 text-sm text-slate-700">{page.title}</p>
      {legal[page.key] && <p className="mt-1 text-xs text-slate-500">Contenu : {contentLabel(legal[page.key])}</p>}
      <p className="mt-1 text-xs text-slate-400">Modifiée : {modified(page.updatedAt)}</p>
      <Link href={`/platform/pages/${page.key}`} className="mt-3 inline-flex min-h-11 items-center text-[13px] font-medium text-navy hover:underline">
        Modifier<span className="sr-only"> {page.label}</span>
      </Link>
    </li>
  ));
}
