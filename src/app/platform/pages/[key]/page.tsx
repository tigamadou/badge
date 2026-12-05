import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatformPage } from "../../page-guard";
import { getRegistryPage, isSitePageKey } from "@/lib/site-pages/registry";
import { resolveSitePage } from "@/lib/site-pages/resolve";
import { isIndexingAllowed, siteBaseUrl } from "@/lib/site-pages/env";
import { SitePageForm } from "@/components/staff/site-pages/SitePageForm";

export const dynamic = "force-dynamic";

export default async function PlatformPageDetail({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!isSitePageKey(key)) notFound();
  const { permissions } = await requirePlatformPage("site_pages.read", `/platform/pages/${key}`);
  const page = await resolveSitePage(key);
  const def = getRegistryPage(key);
  return (
    <div className="space-y-6">
      <div>
        <Link href="/platform/pages" className="text-[13px] font-medium text-navy hover:underline">
          ← Pages publiques
        </Link>
        <h1 className="mt-2 text-xl font-semibold text-navy">{page.label}</h1>
        <p className="mt-0.5 text-sm text-slate-400">{page.path}</p>
      </div>
      <SitePageForm
        pageKey={key}
        label={page.label}
        displayUrl={`${siteBaseUrl()}${page.path}`}
        defaultTitle={def.defaultTitle}
        defaultDescription={def.defaultDescription}
        initial={{
          title: page.titleIsDefault ? "" : page.title,
          description: page.descriptionIsDefault ? "" : page.description,
          noindex: page.storedNoindex,
        }}
        ogImagePath={page.ogImagePath}
        indexingClosed={!isIndexingAllowed()}
        canEdit={permissions.has("site_pages.update")}
      />
    </div>
  );
}
