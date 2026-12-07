import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePlatformPage } from "../../page-guard";
import { getRegistryPage, isSitePageKey } from "@/lib/site-pages/registry";
import { resolveSitePage } from "@/lib/site-pages/resolve";
import { isIndexingAllowed, siteBaseUrl } from "@/lib/site-pages/env";
import { LEGAL_BODY_MAX_LENGTH } from "@/lib/legal/drafts";
import { getLegalDocument, isLegalDocumentKey, type LegalDocumentKey } from "@/lib/legal/registry";
import { SitePageForm } from "@/components/staff/site-pages/SitePageForm";
import { LegalContentTab } from "@/components/staff/site-pages/LegalContentTab";
import { groupVariables } from "@/components/staff/site-pages/legal-form";
import { TabLinks } from "@/components/ui/TabLinks";
import { loadLegalContent } from "./legal-data";
import { resolveTab } from "./tabs";

export const dynamic = "force-dynamic";

export default async function PlatformPageDetail({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams?: Promise<{ onglet?: string | string[] }>;
}) {
  const { key } = await params;
  if (!isSitePageKey(key)) notFound();
  const { permissions } = await requirePlatformPage("site_pages.read", `/platform/pages/${key}`);
  const isLegal = isLegalDocumentKey(key);
  const tab = resolveTab(isLegal, (await searchParams)?.onglet);
  const page = await resolveSitePage(key);
  const def = getRegistryPage(key);
  const canEdit = permissions.has("site_pages.update");
  const legalTab = isLegal && tab === "contenu" ? await legalContentTab(key, permissions, canEdit) : null;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/platform/pages" className="text-[13px] font-medium text-navy hover:underline">
          ← Pages publiques
        </Link>
        <h1 className="mt-2 text-xl font-semibold text-navy">{page.label}</h1>
        <p className="mt-0.5 text-sm text-slate-400">{page.path}</p>
      </div>

      {isLegal && (
        <TabLinks
          label="Sections de la page"
          value={tab}
          tabs={[
            { value: "referencement", label: "Référencement", href: `/platform/pages/${key}?onglet=referencement` },
            { value: "contenu", label: "Contenu", href: `/platform/pages/${key}?onglet=contenu` },
          ]}
        />
      )}

      {legalTab ?? (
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
          canEdit={canEdit}
        />
      )}
    </div>
  );
}

// Fonction (et non composant async) : le rendu reste synchrone côté tests et le chargement n'a lieu que pour cet onglet.
async function legalContentTab(documentKey: LegalDocumentKey, permissions: Set<string>, canEdit: boolean) {
  const doc = getLegalDocument(documentKey);
  const canReadAcceptances = permissions.has("legal.acceptances.read");
  const content = await loadLegalContent(documentKey, { includeAcceptances: doc.requiresAcceptance && canReadAcceptances });
  return (
    <LegalContentTab
      documentKey={documentKey}
      label={doc.label}
      requiresAcceptance={doc.requiresAcceptance}
      content={content}
      variables={groupVariables(content.values)}
      maxLength={LEGAL_BODY_MAX_LENGTH}
      canEdit={canEdit}
      canPublish={permissions.has("legal.publish")}
      canReadAcceptances={canReadAcceptances}
      now={new Date().toISOString()}
    />
  );
}
