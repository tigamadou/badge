import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity-log";
import { isLegalDocumentKey, type LegalDocumentKey } from "./registry";
import { loadLegalValues, resolveVariables } from "./variables";

export type LegalDraftErrorCode = "NOT_FOUND";

export class LegalDraftError extends Error {
  constructor(readonly code: LegalDraftErrorCode) {
    super(code);
    this.name = "LegalDraftError";
  }
}

export const LEGAL_BODY_MAX_LENGTH = 200_000;

export type LegalDraftDto = {
  key: LegalDocumentKey;
  body: string;
  updatedAt: string | null;
  updatedBy: { id: string; name: string } | null;
  hasUnpublishedChanges: boolean;
  check: { unknown: string[]; empty: string[] };
};

function assertKey(key: string): asserts key is LegalDocumentKey {
  if (!isLegalDocumentKey(key)) throw new LegalDraftError("NOT_FOUND");
}

// Corps de la dernière version non annulée : référence du « brouillon modifié ».
function lastVersionBody(key: LegalDocumentKey) {
  return prisma.legalDocumentVersion.findFirst({
    where: { documentKey: key, cancelledAt: null },
    orderBy: { number: "desc" },
    select: { body: true },
  });
}

async function toDto(key: LegalDocumentKey): Promise<LegalDraftDto> {
  const [draft, last] = await Promise.all([
    prisma.legalDocumentDraft.findUnique({
      where: { documentKey: key },
      include: { updatedBy: { select: { id: true, name: true } } },
    }),
    lastVersionBody(key),
  ]);
  // Ligne absente (base jamais migrée) : on repart de la dernière version, sans rien écrire.
  const body = draft?.body ?? last?.body ?? "";
  const { unknown, empty } = resolveVariables(body, await loadLegalValues());
  return {
    key,
    body,
    updatedAt: draft ? draft.updatedAt.toISOString() : null,
    updatedBy: draft?.updatedBy ?? null,
    hasUnpublishedChanges: body !== (last?.body ?? ""),
    check: { unknown, empty },
  };
}

export async function getDraft(key: string): Promise<LegalDraftDto> {
  assertKey(key);
  return toDto(key);
}

export async function saveDraft(
  key: string,
  body: string,
  actor: { userId: string; req?: NextRequest },
): Promise<LegalDraftDto> {
  assertKey(key);
  const before = await prisma.legalDocumentDraft.findUnique({ where: { documentKey: key }, select: { body: true } });
  await prisma.legalDocumentDraft.upsert({
    where: { documentKey: key },
    create: { documentKey: key, body, updatedById: actor.userId },
    update: { body, updatedById: actor.userId },
  });
  // Le corps n'entre jamais dans l'audit : seulement sa taille et l'existence d'un changement.
  await logActivity({
    type: "LEGAL_DRAFT_UPDATED",
    userId: actor.userId,
    targetId: key,
    details: { key, length: body.length, changed: before?.body !== body },
    req: actor.req,
  });
  return toDto(key);
}
