import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { PublicSiteHeader } from "@/components/marketing/PublicSiteHeader";
import { PublicSiteFooter } from "@/components/marketing/PublicSiteFooter";

// Route group (marketing) : chrome partage (header sticky + footer navy) autour
// de toutes les pages publiques du site (accueil, fonctionnalites, tarifs,
// a-propos, contact, pages legales). v4 Bloc site-public.
// La session est lue ici, une seule fois : l'en-tete (client) recoit un booleen
// pour afficher "Mon espace" a un utilisateur connecte.
export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  return (
    <div className="bg-white text-slate-900">
      <PublicSiteHeader signedIn={Boolean(session?.user?.id)} />
      <main>{children}</main>
      <PublicSiteFooter />
    </div>
  );
}
