import type { Metadata } from "next";
import { LegalDocumentPage } from "@/components/marketing/legal/LegalDocumentPage";
import { buildSitePageMetadata } from "@/lib/site-pages/metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return buildSitePageMetadata("privacy");
}

export default function ConfidentialitePage({ searchParams }: { searchParams: Promise<{ version?: string | string[] }> }) {
  return <LegalDocumentPage documentKey="privacy" searchParams={searchParams} />;
}
