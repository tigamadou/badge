import { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity-log";
import { defaultEffectiveAt, minEffectiveAt } from "./dates";
import { getDraft } from "./drafts";
import { enqueueVersionNotice } from "./notify";
import { LEGAL_DOCUMENTS, getLegalDocument, isLegalDocumentKey, type LegalAcceptedBy, type LegalDocumentKey } from "./registry";
import { loadLegalValues, resolveVariables } from "./variables";

type Actor = { userId: string; req?: NextRequest };

export type PublishInput = { change: "MAJOR" | "MINOR"; effectiveAt?: Date; notifyByEmail?: boolean };

export type LegalPublishErrorCode =
  | "NOT_FOUND"
  | "EMPTY_BODY"
  | "VARIABLES"
  | "EFFECTIVE_DATE"
  | "UPCOMING_EXISTS"
  | "CONCURRENT"
  | "CANCEL_NOT_ALLOWED";

export class LegalPublishError extends Error {
  constructor(
    readonly code: LegalPublishErrorCode,
    readonly details?: Record<string, unknown>,
  ) {
    super(code);
    this.name = "LegalPublishError";
  }
}

export type LegalVersionDto = {
  id: string;
  documentKey: LegalDocumentKey;
  number: number;
  change: "INITIAL" | "MAJOR" | "MINOR";
  publishedAt: string;
  effectiveAt: string;
  cancelledAt: string | null;
  notifyByEmail: boolean;
  emailsEnqueuedAt: string | null;
  publishedBy: { id: string; name: string } | null;
  status: "CURRENT" | "UPCOMING" | "PAST" | "CANCELLED";
};

export type LegalDocumentOverview = {
  key: LegalDocumentKey;
  label: string;
  path: string;
  requiresAcceptance: boolean;
  acceptedBy: LegalAcceptedBy | null;
  current: LegalVersionDto | null;
  upcoming: LegalVersionDto | null;
  draftUpdatedAt: string | null;
  hasUnpublishedChanges: boolean;
};

const META_SELECT = {
  id: true,
  documentKey: true,
  number: true,
  change: true,
  publishedAt: true,
  effectiveAt: true,
  cancelledAt: true,
  notifyByEmail: true,
  emailsEnqueuedAt: true,
  publishedBy: { select: { id: true, name: true } },
} satisfies Prisma.LegalDocumentVersionSelect;

type VersionMeta = Prisma.LegalDocumentVersionGetPayload<{ select: typeof META_SELECT }>;

function assertKey(key: string): asserts key is LegalDocumentKey {
  if (!isLegalDocumentKey(key)) throw new LegalPublishError("NOT_FOUND");
}

// Aligné sur getCurrentVersion / getUpcomingVersion : la version en vigueur est le plus grand numéro non annulé échu.
function toDtos(versions: VersionMeta[], now: Date): LegalVersionDto[] {
  const currentNumber = Math.max(
    0,
    ...versions.filter((v) => !v.cancelledAt && v.effectiveAt <= now).map((v) => v.number),
  );
  return versions
    .map((v): LegalVersionDto => {
      const status = v.cancelledAt
        ? "CANCELLED"
        : v.effectiveAt > now
          ? "UPCOMING"
          : v.number === currentNumber
            ? "CURRENT"
            : "PAST";
      return {
        id: v.id,
        documentKey: v.documentKey as LegalDocumentKey,
        number: v.number,
        change: v.change,
        publishedAt: v.publishedAt.toISOString(),
        effectiveAt: v.effectiveAt.toISOString(),
        cancelledAt: v.cancelledAt?.toISOString() ?? null,
        notifyByEmail: v.notifyByEmail,
        emailsEnqueuedAt: v.emailsEnqueuedAt?.toISOString() ?? null,
        publishedBy: v.publishedBy,
        status,
      };
    })
    .sort((a, b) => b.number - a.number);
}

async function loadDtos(key: LegalDocumentKey, now: Date, client: Prisma.TransactionClient | typeof prisma = prisma) {
  const rows = await client.legalDocumentVersion.findMany({ where: { documentKey: key }, select: META_SELECT });
  return toDtos(rows, now);
}

export async function listVersionDtos(key: string, now: Date = new Date()): Promise<LegalVersionDto[]> {
  assertKey(key);
  return loadDtos(key, now);
}

export async function getVersionDto(
  key: string,
  number: number,
  now: Date = new Date(),
): Promise<LegalVersionDto & { body: string }> {
  assertKey(key);
  const dto = (await loadDtos(key, now)).find((v) => v.number === number);
  if (!dto) throw new LegalPublishError("NOT_FOUND");
  const { body } = await prisma.legalDocumentVersion.findUniqueOrThrow({ where: { id: dto.id }, select: { body: true } });
  return { ...dto, body };
}

export async function listDocumentOverview(now: Date = new Date()): Promise<LegalDocumentOverview[]> {
  return Promise.all(
    LEGAL_DOCUMENTS.map(async (doc) => {
      const [versions, draft] = await Promise.all([loadDtos(doc.key, now), getDraft(doc.key)]);
      return {
        key: doc.key,
        label: doc.label,
        path: doc.path,
        requiresAcceptance: doc.requiresAcceptance,
        acceptedBy: doc.acceptedBy,
        current: versions.find((v) => v.status === "CURRENT") ?? null,
        upcoming: versions.find((v) => v.status === "UPCOMING") ?? null,
        draftUpdatedAt: draft.updatedAt,
        hasUnpublishedChanges: draft.hasUnpublishedChanges,
      };
    }),
  );
}

export async function countAcceptancesByVersion(
  key: string,
): Promise<{ versionId: string; number: number; count: number }[]> {
  assertKey(key);
  if (!getLegalDocument(key).requiresAcceptance) return [];
  const versions = await prisma.legalDocumentVersion.findMany({
    where: { documentKey: key },
    select: { id: true, number: true, _count: { select: { acceptances: true } } },
    orderBy: { number: "desc" },
  });
  return versions.map((v) => ({ versionId: v.id, number: v.number, count: v._count.acceptances }));
}

// Règles de type et de date selon le document (spec 47, § 5.2).
function resolveSchedule(key: LegalDocumentKey, input: PublishInput, now: Date) {
  const requiresAcceptance = getLegalDocument(key).requiresAcceptance;
  if (input.change === "MINOR") {
    if (input.effectiveAt) throw new LegalPublishError("EFFECTIVE_DATE", { field: "effectiveAt" });
    if (input.notifyByEmail) throw new LegalPublishError("EFFECTIVE_DATE", { field: "notifyByEmail" });
    return { effectiveAt: now, notifyByEmail: false };
  }
  if (requiresAcceptance) {
    const effectiveAt = input.effectiveAt ?? defaultEffectiveAt(now);
    if (effectiveAt < minEffectiveAt(now)) throw new LegalPublishError("EFFECTIVE_DATE", { field: "effectiveAt" });
    return { effectiveAt, notifyByEmail: true };
  }
  if (input.effectiveAt) throw new LegalPublishError("EFFECTIVE_DATE", { field: "effectiveAt" });
  return { effectiveAt: now, notifyByEmail: input.notifyByEmail ?? false };
}

export async function publishVersion(
  key: string,
  input: PublishInput,
  actor: Actor,
  now: Date = new Date(),
): Promise<{ version: LegalVersionDto; emailsEnqueued: number }> {
  assertKey(key);
  const schedule = resolveSchedule(key, input, now);

  let result: { id: string; emailsEnqueued: number };
  try {
    result = await prisma.$transaction(
      async (tx) => {
        // Le corps publié est celui du brouillon, relu ici : la requête ne transporte jamais de corps.
        const draft = await tx.legalDocumentDraft.findUnique({ where: { documentKey: key } });
        const body = draft
          ? draft.body
          : ((await tx.legalDocumentVersion.findFirst({
              where: { documentKey: key, cancelledAt: null },
              orderBy: { number: "desc" },
              select: { body: true },
            }))?.body ?? "");
        if (body.trim() === "") throw new LegalPublishError("EMPTY_BODY");
        const { unknown, empty } = resolveVariables(body, await loadLegalValues());
        if (unknown.length > 0 || empty.length > 0) throw new LegalPublishError("VARIABLES", { unknown, empty });

        const upcoming = await tx.legalDocumentVersion.findFirst({
          where: { documentKey: key, cancelledAt: null, effectiveAt: { gt: now } },
          orderBy: { number: "desc" },
          select: { number: true, effectiveAt: true },
        });
        if (upcoming) {
          throw new LegalPublishError("UPCOMING_EXISTS", {
            number: upcoming.number,
            effectiveAt: upcoming.effectiveAt.toISOString(),
          });
        }

        const last = await tx.legalDocumentVersion.aggregate({ where: { documentKey: key }, _max: { number: true } });
        const created = await tx.legalDocumentVersion.create({
          data: {
            documentKey: key,
            number: (last._max.number ?? 0) + 1,
            body,
            change: input.change,
            publishedAt: now,
            effectiveAt: schedule.effectiveAt,
            notifyByEmail: schedule.notifyByEmail,
            publishedById: actor.userId,
          },
          select: { id: true },
        });
        const notice = schedule.notifyByEmail
          ? await enqueueVersionNotice(created.id, tx, { now })
          : { enqueued: 0 };
        return { id: created.id, emailsEnqueued: notice.enqueued };
      },
      { timeout: 60_000 },
    );
  } catch (err) {
    // P2002 : numéro déjà pris par une publication concurrente ; P2034 : conflit ou interblocage de transaction.
    if (err instanceof Prisma.PrismaClientKnownRequestError && (err.code === "P2002" || err.code === "P2034")) {
      throw new LegalPublishError("CONCURRENT");
    }
    throw err;
  }

  const version = (await loadDtos(key, now)).find((v) => v.id === result.id)!;
  await logActivity({
    type: "LEGAL_VERSION_PUBLISHED",
    userId: actor.userId,
    targetId: version.id,
    details: {
      key,
      number: version.number,
      change: version.change,
      effectiveAt: version.effectiveAt,
      notifyByEmail: version.notifyByEmail,
      recipients: result.emailsEnqueued,
    },
    req: actor.req,
  });
  return { version, emailsEnqueued: result.emailsEnqueued };
}

export async function cancelVersion(
  key: string,
  number: number,
  actor: Actor,
  now: Date = new Date(),
): Promise<LegalVersionDto> {
  assertKey(key);
  await prisma.$transaction(async (tx) => {
    const version = await tx.legalDocumentVersion.findUnique({
      where: { documentKey_number: { documentKey: key, number } },
      select: { id: true, cancelledAt: true, _count: { select: { acceptances: true } } },
    });
    if (!version) throw new LegalPublishError("NOT_FOUND");
    // Toutes les conditions sont dans le where : pas de lecture puis écriture sans garde.
    const { count } = await tx.legalDocumentVersion.updateMany({
      where: { id: version.id, cancelledAt: null, effectiveAt: { gt: now }, acceptances: { none: {} } },
      data: { cancelledAt: now },
    });
    if (count === 0) {
      const reason = version.cancelledAt
        ? "ALREADY_CANCELLED"
        : version._count.acceptances > 0
          ? "HAS_ACCEPTANCES"
          : "IN_FORCE";
      throw new LegalPublishError("CANCEL_NOT_ALLOWED", { reason });
    }
  });

  const dto = (await loadDtos(key, now)).find((v) => v.number === number)!;
  await logActivity({
    type: "LEGAL_VERSION_CANCELLED",
    userId: actor.userId,
    targetId: dto.id,
    details: { key, number, change: dto.change, effectiveAt: dto.effectiveAt },
    req: actor.req,
  });
  return dto;
}
