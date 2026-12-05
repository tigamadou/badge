import { cache } from "react";
import type { SitePage } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isIndexingAllowed } from "./env";
import { SITE_PAGES, getRegistryPage, type SitePageKey } from "./registry";

export type ResolvedSitePage = {
  key: SitePageKey;
  path: string;
  label: string;
  title: string;
  description: string;
  ogImagePath: string | null;
  /** Indexation effective : forcée à `true` (noindex) hors production. */
  noindex: boolean;
  storedNoindex: boolean;
  titleIsDefault: boolean;
  descriptionIsDefault: boolean;
  updatedAt: Date | null;
  updatedById: string | null;
};

function merge(key: SitePageKey, row: SitePage | null): ResolvedSitePage {
  const def = getRegistryPage(key);
  const title = row?.title?.trim() ?? "";
  const description = row?.description?.trim() ?? "";
  const storedNoindex = row?.noindex ?? false;
  return {
    key,
    path: def.path,
    label: def.label,
    title: title || def.defaultTitle,
    description: description || def.defaultDescription,
    ogImagePath: row?.ogImageKey ? `/api/public/site-pages/${key}/og-image` : null,
    noindex: !isIndexingAllowed() || storedNoindex,
    storedNoindex,
    titleIsDefault: !title,
    descriptionIsDefault: !description,
    updatedAt: row?.updatedAt ?? null,
    updatedById: row?.updatedById ?? null,
  };
}

// Dédoublonné par requête : generateMetadata et la page partagent une seule lecture.
export const resolveSitePage = cache(async (key: SitePageKey): Promise<ResolvedSitePage> => {
  try {
    return merge(key, await prisma.sitePage.findUnique({ where: { key } }));
  } catch (err) {
    console.error("[site-pages] lecture impossible, valeurs par défaut", err);
    return merge(key, null);
  }
});

/** Les huit pages résolues, dans l'ordre du registre, en une seule requête. */
export async function listSitePages(): Promise<ResolvedSitePage[]> {
  let rows: SitePage[] = [];
  try {
    rows = await prisma.sitePage.findMany();
  } catch (err) {
    console.error("[site-pages] lecture impossible, valeurs par défaut", err);
  }
  const byKey = new Map(rows.map((row) => [row.key, row]));
  return SITE_PAGES.map((page) => merge(page.key, byKey.get(page.key) ?? null));
}
