import type { MetadataRoute } from "next";
import { isIndexingAllowed, siteBaseUrl } from "@/lib/site-pages/env";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (!isIndexingAllowed()) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      // L'image de partage doit rester lisible par les robots des réseaux sociaux.
      allow: ["/api/public/site-pages/"],
      disallow: ["/platform", "/org", "/event", "/account", "/api"],
    },
    sitemap: `${siteBaseUrl()}/sitemap.xml`,
  };
}
