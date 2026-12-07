import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { displayFont } from "@/components/marketing/styles";

// Gabarit des pages légales : lien retour, titre display, ligne de version, bandeau éventuel,
// puis contenu en prose. Les variantes Tailwind complètent `.legal-prose` (globals.css) pour les
// éléments que produit le rendu Markdown.
const PROSE_EXTRAS = [
  "[&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:text-[16px] [&_h3]:font-semibold [&_h3]:text-slate-900",
  "[&_ol]:mb-3.5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-[22px] [&_ol]:text-[15px] [&_ol]:leading-[1.7] [&_ol]:text-slate-700",
  "[&_strong]:font-semibold [&_strong]:text-slate-900",
  "[&_blockquote]:mb-3.5 [&_blockquote]:border-l-4 [&_blockquote]:border-line [&_blockquote]:pl-4 [&_blockquote]:text-slate-600",
  "[&_code]:rounded [&_code]:bg-mist [&_code]:px-1 [&_code]:text-[13px]",
  "[&_table]:mb-3.5 [&_table]:w-full [&_table]:border-collapse [&_table]:text-[14px]",
  "[&_th]:border [&_th]:border-line [&_th]:bg-mist [&_th]:px-3 [&_th]:py-2 [&_th]:text-left",
  "[&_td]:border [&_td]:border-line [&_td]:px-3 [&_td]:py-2",
].join(" ");

export function LegalLayout({
  title,
  versionLine,
  banner,
  children,
}: {
  title: string;
  versionLine?: React.ReactNode;
  banner?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[760px] px-4 py-14 sm:px-7">
      <Link href="/" className="mb-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-navy hover:underline">
        <Icon name="arrow-left" size={14} /> Retour à l&apos;accueil
      </Link>
      <h1 style={displayFont} className="text-[34px] font-bold tracking-tight text-slate-900">
        {title}
      </h1>
      {versionLine ? <p className="mt-2 text-[13px] text-slate-500">{versionLine}</p> : null}
      {banner ? <div className="mt-5 flex flex-col gap-3">{banner}</div> : null}
      <div className={`legal-prose mt-10 flex flex-col break-words ${PROSE_EXTRAS}`}>{children}</div>
    </div>
  );
}
