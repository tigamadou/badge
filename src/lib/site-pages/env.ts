import { readBadgeEnv } from "@/lib/badge-env";

/** Indexation possible seulement en production réelle ; absent ou inconnu = fermé. */
export function isIndexingAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return readBadgeEnv(env) === "prod";
}

const FALLBACK_BASE_URL = "http://localhost:3785";

/** URL publique du site (NEXTAUTH_URL sans barre finale) ; jamais d'exception. */
export function siteBaseUrl(env: Record<string, string | undefined> = process.env): string {
  try {
    return new URL(env.NEXTAUTH_URL ?? "").origin;
  } catch {
    return FALLBACK_BASE_URL;
  }
}
