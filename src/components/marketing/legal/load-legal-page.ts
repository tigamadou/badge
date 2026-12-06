import type { LegalChangeType, LegalDocumentVersion } from "@prisma/client";
import type { LegalDocumentKey } from "@/lib/legal/registry";
import { getCurrentVersion, getUpcomingVersion, getVersion, listVersions } from "@/lib/legal/versions-read";
import { loadLegalValues } from "@/lib/legal/variables";
import { renderLegal } from "@/lib/legal/render";

export type LegalVersionStatus = "current" | "upcoming" | "superseded" | "cancelled";

export type LegalHistoryEntry = {
  number: number;
  change: LegalChangeType;
  publishedAt: Date;
  effectiveAt: Date;
  status: LegalVersionStatus;
};

export type LegalPageData =
  | {
      kind: "document";
      documentKey: LegalDocumentKey;
      number: number;
      change: LegalChangeType;
      effectiveAt: Date;
      status: LegalVersionStatus;
      html: string;
      currentNumber: number | null;
      upcoming: { number: number; effectiveAt: Date } | null;
      history: LegalHistoryEntry[];
    }
  | { kind: "unavailable" }
  | { kind: "not-found" };

export const EMPTY_VALUE_PLACEHOLDER = "[non renseigné]";

export function parseVersionParam(raw: string | string[] | undefined): number | null | "invalid" {
  if (raw === undefined) return null;
  if (typeof raw !== "string" || !/^[1-9]\d{0,5}$/.test(raw)) return "invalid";
  return Number(raw);
}

export function versionStatus(
  v: Pick<LegalDocumentVersion, "number" | "effectiveAt" | "cancelledAt">,
  currentNumber: number | null,
  now: Date,
): LegalVersionStatus {
  if (v.cancelledAt) return "cancelled";
  if (v.effectiveAt.getTime() > now.getTime()) return "upcoming";
  return v.number === currentNumber ? "current" : "superseded";
}

// Une variable vide ne casse jamais la page : elle est remplacée par un repère visible (A10).
function fillEmptyValues(values: Record<string, string>): Record<string, string> {
  const filled: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    filled[key] = value.trim() === "" ? EMPTY_VALUE_PLACEHOLDER : value;
  }
  return filled;
}

export async function loadLegalPage(
  key: LegalDocumentKey,
  rawVersion: string | string[] | undefined,
  now: Date = new Date(),
): Promise<LegalPageData> {
  const requested = parseVersionParam(rawVersion);
  if (requested === "invalid") return { kind: "not-found" };

  try {
    const current = await getCurrentVersion(key, now);
    const version = requested === null ? current : await getVersion(key, requested);
    if (!version) return requested === null ? { kind: "unavailable" } : { kind: "not-found" };

    const values = fillEmptyValues(await loadLegalValues());
    const rendered = renderLegal(version.body, values);
    if (rendered.unknown.length > 0) {
      console.error(`[legal] variables inconnues dans ${key} v${version.number} : ${rendered.unknown.join(", ")}`);
      return { kind: "unavailable" };
    }

    const currentNumber = current?.number ?? null;
    const upcomingVersion = await getUpcomingVersion(key, now);
    const history = (await listVersions(key)).map((v) => ({
      number: v.number,
      change: v.change,
      publishedAt: v.publishedAt,
      effectiveAt: v.effectiveAt,
      status: versionStatus(v, currentNumber, now),
    }));

    return {
      kind: "document",
      documentKey: key,
      number: version.number,
      change: version.change,
      effectiveAt: version.effectiveAt,
      status: versionStatus(version, currentNumber, now),
      html: rendered.html,
      currentNumber,
      upcoming:
        upcomingVersion && version.number < upcomingVersion.number
          ? { number: upcomingVersion.number, effectiveAt: upcomingVersion.effectiveAt }
          : null,
      history,
    };
  } catch (error) {
    console.error(`[legal] lecture impossible pour ${key}`, error);
    return { kind: "unavailable" };
  }
}
