import type { Prisma, PrismaClient } from "@prisma/client";
import { getLegalDocument, isLegalDocumentKey } from "./registry";
import { legalTextHash, renderLegal } from "./render";
import { toLegalValues, type LegalValues } from "./variables";

export type AcceptableKey = "terms" | "service-terms";

export type Db = Prisma.TransactionClient | PrismaClient;

export type RenderedLegalText = { content: string; sha256: string };

export type AcceptanceMeta = { ipAddress?: string | null; userAgent?: string | null };

const IP_MAX = 45;
const USER_AGENT_MAX = 512;

export class LegalAcceptanceError extends Error {
  constructor(
    public code: "TEXT_UNRESOLVED" | "TEXT_CHANGED" | "VERSION_NOT_FOUND" | "NOT_ACCEPTABLE",
    message?: string,
  ) {
    super(message ?? code);
    this.name = "LegalAcceptanceError";
  }
}

export function computeRenderedText(body: string, values: LegalValues): RenderedLegalText {
  const { text, unknown, empty } = renderLegal(body, values);
  if (unknown.length > 0 || empty.length > 0) {
    throw new LegalAcceptanceError("TEXT_UNRESOLVED", `Variables non résolues : ${[...unknown, ...empty].join(", ")}`);
  }
  return { content: text, sha256: legalTextHash(text) };
}

export function acceptanceMetaFromRequest(req: Request): AcceptanceMeta {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim() || null;
  const userAgent = req.headers.get("user-agent") || null;
  return { ipAddress: ip ? ip.slice(0, IP_MAX) : null, userAgent: userAgent ? userAgent.slice(0, USER_AGENT_MAX) : null };
}

export type RecordAcceptanceInput = {
  userId: string;
  versionId: string;
  orgId?: string | null;
  expectedHash?: string;
  meta?: AcceptanceMeta;
};

export type RecordAcceptanceResult = {
  acceptanceId: string;
  renderedTextHash: string;
  created: boolean;
};

export async function recordAcceptance(db: Db, input: RecordAcceptanceInput): Promise<RecordAcceptanceResult> {
  const version = await db.legalDocumentVersion.findUnique({ where: { id: input.versionId } });
  if (!version || version.cancelledAt) throw new LegalAcceptanceError("VERSION_NOT_FOUND");
  if (!isLegalDocumentKey(version.documentKey)) throw new LegalAcceptanceError("NOT_ACCEPTABLE");

  const def = getLegalDocument(version.documentKey);
  if (!def.requiresAcceptance) throw new LegalAcceptanceError("NOT_ACCEPTABLE");
  const orgId = input.orgId ?? null;
  if (def.acceptedBy === "org-owner" ? !orgId : orgId) throw new LegalAcceptanceError("NOT_ACCEPTABLE");

  const settings = await db.platformSettings.findUnique({ where: { id: "singleton" } });
  const rendered = computeRenderedText(version.body, toLegalValues(settings));
  if (input.expectedHash !== undefined && input.expectedHash !== rendered.sha256) {
    throw new LegalAcceptanceError("TEXT_CHANGED");
  }

  await db.legalRenderedText.createMany({ data: [rendered], skipDuplicates: true });

  const scopeKey = orgId ?? "";
  const inserted = await db.legalAcceptance.createMany({
    data: [
      {
        userId: input.userId,
        versionId: version.id,
        orgId,
        scopeKey,
        renderedTextHash: rendered.sha256,
        ipAddress: input.meta?.ipAddress ?? null,
        userAgent: input.meta?.userAgent ?? null,
      },
    ],
    skipDuplicates: true,
  });

  const row = await db.legalAcceptance.findUniqueOrThrow({
    where: { userId_versionId_scopeKey: { userId: input.userId, versionId: version.id, scopeKey } },
    select: { id: true, renderedTextHash: true },
  });
  const created = inserted.count > 0;

  if (created) {
    await db.activityLog.create({
      data: {
        type: "LEGAL_TERMS_ACCEPTED",
        userId: input.userId,
        orgId,
        targetId: version.id,
        details: {
          documentKey: version.documentKey,
          number: version.number,
          orgId,
          renderedTextHash: rendered.sha256,
        },
        ipAddress: input.meta?.ipAddress ?? null,
        userAgent: input.meta?.userAgent ?? null,
      },
    });
  }

  return { acceptanceId: row.id, renderedTextHash: row.renderedTextHash, created };
}
