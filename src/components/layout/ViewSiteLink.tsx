import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

// Lien vers le site public, commun aux en-têtes des quatre espaces connectés.
// Même onglet : « Mon espace » ramène à l'espace.
export function ViewSiteLink() {
  return (
    <Link
      href="/"
      aria-label="Voir le site"
      title="Voir le site"
      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-slate-600 transition-colors hover:text-navy"
    >
      <Icon name="external-link" size={16} />
      <span className="hidden sm:inline">Voir le site</span>
    </Link>
  );
}
