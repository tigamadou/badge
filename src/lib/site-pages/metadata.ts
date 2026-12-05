import type { Metadata } from "next";
import { connection } from "next/server";
import type { SitePageKey } from "./registry";
import { resolveSitePage } from "./resolve";

/** Métadonnées d'une page publique : registre + surcharge, noindex forcé hors production. */
export async function buildSitePageMetadata(key: SitePageKey): Promise<Metadata> {
  // BADGE_ENV et NEXTAUTH_URL se lisent à l'exécution : rien ne doit être figé au build.
  await connection();
  const page = await resolveSitePage(key);
  const images = page.ogImagePath ? [{ url: page.ogImagePath }] : undefined;
  return {
    title: { absolute: page.title },
    description: page.description,
    alternates: { canonical: page.path },
    openGraph: {
      type: "website",
      locale: "fr_FR",
      title: page.title,
      description: page.description,
      url: page.path,
      ...(images ? { images } : {}),
    },
    twitter: {
      card: images ? "summary_large_image" : "summary",
      title: page.title,
      description: page.description,
      ...(images ? { images: [page.ogImagePath!] } : {}),
    },
    robots: page.noindex ? { index: false, follow: false } : { index: true, follow: true },
  };
}
