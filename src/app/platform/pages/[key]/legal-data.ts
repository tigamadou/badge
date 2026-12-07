import { getDraft } from "@/lib/legal/drafts";
import { countAcceptancesByVersion, listVersionDtos } from "@/lib/legal/publish";
import { loadLegalValues, type LegalValues } from "@/lib/legal/variables";
import type { LegalVersionRow } from "@/components/staff/site-pages/legal-form";

export type LegalContentData = {
  draft: { body: string; updatedAt: string | null };
  values: LegalValues;
  versions: LegalVersionRow[];
  currentNumber: number | null;
  upcomingNumber: number | null;
};

/** Lecture pure (aucune écriture, aucun audit). Les comptes ne sont lus qu'avec `includeAcceptances` : une seule requête. */
export async function loadLegalContent(
  key: string,
  options: { includeAcceptances: boolean },
  now: Date = new Date(),
): Promise<LegalContentData> {
  const [draft, values, dtos, counts] = await Promise.all([
    getDraft(key),
    loadLegalValues(),
    listVersionDtos(key, now),
    options.includeAcceptances ? countAcceptancesByVersion(key) : Promise.resolve(null),
  ]);
  const byVersion = new Map((counts ?? []).map((c) => [c.versionId, c.count]));
  const versions = dtos.map((dto): LegalVersionRow => ({
    ...dto,
    // Document informatif : countAcceptancesByVersion renvoie [] -> pas de compte.
    acceptanceCount: counts && counts.length > 0 ? (byVersion.get(dto.id) ?? 0) : null,
  }));
  return {
    draft: { body: draft.body, updatedAt: draft.updatedAt },
    values,
    versions,
    currentNumber: dtos.find((v) => v.status === "CURRENT")?.number ?? null,
    upcomingNumber: dtos.find((v) => v.status === "UPCOMING")?.number ?? null,
  };
}
