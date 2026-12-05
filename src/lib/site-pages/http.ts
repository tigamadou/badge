import { NextResponse } from "next/server";
import { SitePageError, type SitePageErrorCode } from "./admin";

const STATUS: Record<SitePageErrorCode, number> = {
  NOT_FOUND: 404,
  NO_IMAGE: 404,
  BAD_TYPE: 415,
  TOO_LARGE: 413,
};

/** Convertit une SitePageError en réponse JSON ; relance toute autre erreur. */
export function sitePageErrorResponse(err: unknown): NextResponse {
  if (err instanceof SitePageError) {
    return NextResponse.json({ error: err.code, code: err.code }, { status: STATUS[err.code] });
  }
  throw err;
}
