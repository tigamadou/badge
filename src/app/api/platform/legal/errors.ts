import { NextResponse } from "next/server";
import { LegalDraftError } from "@/lib/legal/drafts";
import { LegalPublishError, type LegalPublishErrorCode } from "@/lib/legal/publish";

const STATUS: Record<LegalPublishErrorCode, number> = {
  NOT_FOUND: 404,
  EMPTY_BODY: 422,
  VARIABLES: 422,
  EFFECTIVE_DATE: 422,
  UPCOMING_EXISTS: 409,
  CONCURRENT: 409,
  CANCEL_NOT_ALLOWED: 409,
};

// Codes dont la réponse ne porte que `error` (contrat du panneau).
const ERROR_ONLY: readonly LegalPublishErrorCode[] = ["EMPTY_BODY", "CONCURRENT"];

/** Convertit une erreur légale typée en réponse JSON ; relance toute autre erreur. */
export function legalErrorResponse(err: unknown): NextResponse {
  if (err instanceof LegalDraftError) {
    return NextResponse.json({ error: err.code, code: err.code }, { status: 404 });
  }
  if (err instanceof LegalPublishError) {
    const body = ERROR_ONLY.includes(err.code)
      ? { error: err.code }
      : { error: err.code, code: err.code, ...(err.code === "EFFECTIVE_DATE" ? {} : err.details) };
    return NextResponse.json(body, { status: STATUS[err.code] });
  }
  throw err;
}

export const notFound = () => NextResponse.json({ error: "NOT_FOUND", code: "NOT_FOUND" }, { status: 404 });

export function validationError(issues: unknown) {
  return NextResponse.json({ error: "VALIDATION", issues }, { status: 422 });
}


/** Numéro de version d'un segment d'URL : entier >= 1, sinon null. */
export function parseVersionNumber(raw: string): number | null {
  return /^[1-9]\d*$/.test(raw) ? Number(raw) : null;
}
