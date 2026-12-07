// Appels réseau de l'onglet « Contenu » : routes /api/platform/legal/** (fetch injectable pour les tests).
import { formatLegalDate } from "@/lib/legal/dates";
import { ActionError } from "@/lib/toast";
import type { LegalVersionDto } from "@/lib/legal/publish";
import type { PublishPayload } from "./legal-form";

export type FetchFn = typeof fetch;

const base = (key: string) => `/api/platform/legal/documents/${encodeURIComponent(key)}`;
const JSON_HEADERS = { "content-type": "application/json" };

type ErrorBody = {
  error?: string;
  code?: string;
  unknown?: string[];
  empty?: string[];
  number?: number;
  effectiveAt?: string;
  reason?: string;
};

export type PublishFailure = {
  ok: false;
  status: number;
  code: string;
  message: string;
  unknown: string[];
  empty: string[];
};

export type PublishResult = { ok: true; version: LegalVersionDto; emailsEnqueued: number } | PublishFailure;

const CANCEL_REASONS: Record<string, string> = {
  ALREADY_CANCELLED: "Cette version est déjà annulée.",
  IN_FORCE: "Cette version est déjà en vigueur : elle ne peut plus être annulée.",
  HAS_ACCEPTANCES: "Cette version a déjà été acceptée : elle ne peut plus être annulée.",
};

export function legalErrorMessage(status: number, body: ErrorBody): string {
  const code = body.code ?? body.error;
  switch (code) {
    case "VARIABLES":
      return "Le brouillon contient des variables inconnues ou non renseignées.";
    case "EMPTY_BODY":
      return "Le brouillon est vide : rien à publier.";
    case "EFFECTIVE_DATE":
      return "La date d'entrée en vigueur est refusée : elle doit être au plus tôt demain.";
    case "UPCOMING_EXISTS": {
      const detail = body.number && body.effectiveAt ? ` (version ${body.number}, le ${formatLegalDate(new Date(body.effectiveAt))})` : "";
      return `Une version à venir existe déjà${detail} : annulez-la avant d'en publier une nouvelle.`;
    }
    case "CONCURRENT":
      return "Une autre publication est en cours. Réessayez dans un instant.";
    case "CANCEL_NOT_ALLOWED":
      return (body.reason && CANCEL_REASONS[body.reason]) || "Cette version ne peut pas être annulée.";
    case "NOT_FOUND":
      return "Document ou version introuvable.";
    default:
      return status === 403 ? "Vous n'avez pas le droit d'effectuer cette action." : "Une erreur est survenue. Réessayez.";
  }
}

async function readJson<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function saveDraft(key: string, body: string, fetchFn: FetchFn = fetch) {
  const res = await fetchFn(`${base(key)}/draft`, { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify({ body }) });
  if (!res.ok) throw res;
  return res;
}

/** 409 et 422 ne lèvent pas : le formulaire les affiche. */
export async function publishVersion(key: string, payload: PublishPayload, fetchFn: FetchFn = fetch): Promise<PublishResult> {
  const res = await fetchFn(`${base(key)}/publish`, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(payload) });
  if (res.ok) {
    const data = (await res.json()) as { version: LegalVersionDto; emailsEnqueued: number };
    return { ok: true, version: data.version, emailsEnqueued: data.emailsEnqueued };
  }
  const body = (await readJson<ErrorBody>(res)) ?? {};
  return {
    ok: false,
    status: res.status,
    code: body.code ?? body.error ?? "UNKNOWN",
    message: legalErrorMessage(res.status, body),
    unknown: body.unknown ?? [],
    empty: body.empty ?? [],
  };
}

/** Lève une ActionError en français (le toast affiche le message tel quel). */
export async function cancelVersion(key: string, number: number, fetchFn: FetchFn = fetch) {
  const res = await fetchFn(`${base(key)}/versions/${number}/cancel`, { method: "POST" });
  if (!res.ok) throw new ActionError(legalErrorMessage(res.status, (await readJson<ErrorBody>(res)) ?? {}));
  return res;
}

export async function fetchVersion(key: string, number: number, fetchFn: FetchFn = fetch) {
  const res = await fetchFn(`${base(key)}/versions/${number}`);
  if (!res.ok) throw res;
  return ((await res.json()) as { version: LegalVersionDto & { body: string } }).version;
}

export type PreviewResult = { html: string; unknown: string[]; empty: string[] };

export async function fetchPreview(key: string, body: string, fetchFn: FetchFn = fetch): Promise<PreviewResult> {
  const res = await fetchFn(`${base(key)}/preview`, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ body }) });
  if (!res.ok) throw res;
  return (await res.json()) as PreviewResult;
}
