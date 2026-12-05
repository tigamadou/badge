import { DESCRIPTION_HINT } from "@/lib/site-pages/limits";

export function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** Aperçu d'un résultat de moteur de recherche ; un champ vide retombe sur la valeur par défaut. */
export function SearchPreview({
  title,
  description,
  defaultTitle,
  defaultDescription,
  url,
}: {
  title: string;
  description: string;
  defaultTitle: string;
  defaultDescription: string;
  url: string;
}) {
  const shownTitle = title.trim() || defaultTitle;
  const shownDescription = truncate(description.trim() || defaultDescription, DESCRIPTION_HINT);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4" aria-label="Aperçu dans les résultats de recherche">
      <p className="truncate text-xs text-slate-500">{url}</p>
      <p className="mt-1 text-lg leading-snug text-[#1a0dab]">{shownTitle}</p>
      <p className="mt-1 text-sm text-slate-600">{shownDescription}</p>
    </div>
  );
}
