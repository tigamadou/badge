import { notFound } from "next/navigation";
import { LegalLayout } from "@/components/marketing/LegalLayout";
import { getLegalDocument, type LegalDocumentKey } from "@/lib/legal/registry";
import { loadLegalPage } from "./load-legal-page";
import { LegalUnavailable } from "./LegalUnavailable";
import { UpcomingVersionNotice } from "./UpcomingVersionNotice";
import { VersionBanner } from "./VersionBanner";
import { VersionHistory } from "./VersionHistory";
import { VersionLine } from "./VersionLine";
import { TITLES } from "./titles";

export async function LegalDocumentPage({
  documentKey,
  searchParams,
}: {
  documentKey: LegalDocumentKey;
  searchParams: Promise<{ version?: string | string[] }>;
}) {
  const { version } = await searchParams;
  const data = await loadLegalPage(documentKey, version);
  const title = TITLES[documentKey];

  if (data.kind === "not-found") notFound();
  if (data.kind === "unavailable") {
    return (
      <LegalLayout title={title}>
        <LegalUnavailable />
      </LegalLayout>
    );
  }

  const { path } = getLegalDocument(documentKey);
  return (
    <LegalLayout
      title={title}
      versionLine={<VersionLine number={data.number} status={data.status} effectiveAt={data.effectiveAt} />}
      banner={
        <>
          <VersionBanner status={data.status} number={data.number} effectiveAt={data.effectiveAt} path={path} />
          {data.upcoming ? (
            <UpcomingVersionNotice number={data.upcoming.number} effectiveAt={data.upcoming.effectiveAt} path={path} />
          ) : null}
        </>
      }
    >
      <div dangerouslySetInnerHTML={{ __html: data.html }} />
      <VersionHistory history={data.history} displayed={data.number} path={path} />
    </LegalLayout>
  );
}
