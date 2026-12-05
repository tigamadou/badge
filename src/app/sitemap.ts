import type { MetadataRoute } from "next";
import { isIndexingAllowed, siteBaseUrl } from "@/lib/site-pages/env";
import { listSitePages } from "@/lib/site-pages/resolve";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isIndexingAllowed()) return [];
  const base = siteBaseUrl();
  const pages = await listSitePages();
  return pages
    .filter((page) => !page.noindex)
    .map((page) => ({
      url: `${base}${page.path}`,
      ...(page.updatedAt ? { lastModified: page.updatedAt } : {}),
    }));
}
