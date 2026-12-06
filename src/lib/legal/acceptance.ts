import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { safeInternalPath } from "@/lib/safe-path";
import { getLegalDocument, isLegalDocumentKey } from "./registry";
import { legalTextHash, renderLegal } from "./render";
import { getRequiredVersion } from "./versions-read";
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

export type PendingAcceptance = {
  documentKey: AcceptableKey;
  versionId: string;
  versionNumber: number;
  change: "INITIAL" | "MAJOR" | "MINOR";
  effectiveAt: Date;
  orgId: string | null;
  orgName: string | null;
};

export type WaitingOrg = { orgId: string; orgName: string };

export type AcceptanceStatus = {
  blocking: PendingAcceptance[];
  upcoming: PendingAcceptance[];
  waitingOrgs: WaitingOrg[];
};

export type StatusOptions = { includeInitial?: boolean };

export const EMPTY_STATUS: AcceptanceStatus = { blocking: [], upcoming: [], waitingOrgs: [] };

type Version = { id: string; number: number; change: "INITIAL" | "MAJOR" | "MINOR"; effectiveAt: Date };

function pending(key: AcceptableKey, v: Version, org?: { id: string; name: string }): PendingAcceptance {
  return {
    documentKey: key,
    versionId: v.id,
    versionNumber: v.number,
    change: v.change,
    effectiveAt: v.effectiveAt,
    orgId: org?.id ?? null,
    orgName: org?.name ?? null,
  };
}

// Dernière version MAJOR à venir : `getUpcomingVersion` renverrait une correction MINOR postérieure et la masquerait.
function getUpcomingMajor(key: AcceptableKey, now: Date) {
  return prisma.legalDocumentVersion.findFirst({
    where: { documentKey: key, cancelledAt: null, effectiveAt: { gt: now }, change: "MAJOR" },
    orderBy: { number: "desc" },
  });
}

export async function getAcceptanceStatus(
  userId: string,
  now: Date = new Date(),
  options: StatusOptions = {},
): Promise<AcceptanceStatus> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isStaff: true } });
  if (!user || user.isStaff) return EMPTY_STATUS;

  const [termsRequiredRaw, serviceRequiredRaw, termsNext, serviceNext] = await Promise.all([
    getRequiredVersion("terms", now),
    getRequiredVersion("service-terms", now),
    getUpcomingMajor("terms", now),
    getUpcomingMajor("service-terms", now),
  ]);
  const keep = (v: Version | null) => (v && (options.includeInitial || v.change !== "INITIAL") ? v : null);
  const termsRequired = keep(termsRequiredRaw);
  const serviceRequired = keep(serviceRequiredRaw);

  const memberships =
    serviceRequired || serviceNext
      ? await prisma.orgMembership.findMany({
          where: { userId, organization: { archived: false } },
          select: {
            role: true,
            roleId: true,
            roleRef: { select: { systemKey: true } },
            organization: { select: { id: true, name: true } },
          },
        })
      : [];
  // Même critère que `assertNotLastOwner` (auth-guards) : rôle système OWNER, ou forme héritée sans roleId.
  const isOwner = (m: (typeof memberships)[number]) =>
    m.roleRef?.systemKey === "OWNER" || (m.roleId === null && m.role === "OWNER");
  const owned = memberships.filter(isOwner).map((m) => m.organization).sort((a, b) => a.name.localeCompare(b.name));
  const others = memberships.filter((m) => !isOwner(m)).map((m) => m.organization).sort((a, b) => a.name.localeCompare(b.name));

  const termsFloor = Math.min(termsRequired?.number ?? Infinity, termsNext?.number ?? Infinity);
  const serviceFloor = Math.min(serviceRequired?.number ?? Infinity, serviceNext?.number ?? Infinity);
  const orgIds = [...owned, ...others].map((o) => o.id);

  const accepted = await prisma.legalAcceptance.findMany({
    where: {
      OR: [
        ...(Number.isFinite(termsFloor)
          ? [{ userId, orgId: null, version: { documentKey: "terms", number: { gte: termsFloor } } }]
          : []),
        ...(Number.isFinite(serviceFloor) && orgIds.length > 0
          ? [{ orgId: { in: orgIds }, version: { documentKey: "service-terms", number: { gte: serviceFloor } } }]
          : []),
      ],
    },
    select: { orgId: true, version: { select: { number: true } } },
  });
  const best = (orgId: string | null) =>
    accepted.filter((a) => a.orgId === orgId).reduce((max, a) => Math.max(max, a.version.number), 0);
  const satisfied = (orgId: string | null, v: Version) => best(orgId) >= v.number;

  const status: AcceptanceStatus = { blocking: [], upcoming: [], waitingOrgs: [] };
  if (termsRequired && !satisfied(null, termsRequired)) status.blocking.push(pending("terms", termsRequired));
  if (termsNext && !satisfied(null, termsNext)) status.upcoming.push(pending("terms", termsNext));
  for (const org of owned) {
    if (serviceRequired && !satisfied(org.id, serviceRequired)) status.blocking.push(pending("service-terms", serviceRequired, org));
    if (serviceNext && !satisfied(org.id, serviceNext)) status.upcoming.push(pending("service-terms", serviceNext, org));
  }
  if (serviceRequired && !options.includeInitial) {
    for (const org of others) {
      if (!satisfied(org.id, serviceRequired)) status.waitingOrgs.push({ orgId: org.id, orgName: org.name });
    }
  }
  return status;
}

export async function getPendingAcceptances(
  userId: string,
  now?: Date,
  options?: StatusOptions,
): Promise<PendingAcceptance[]> {
  return (await getAcceptanceStatus(userId, now, options)).blocking;
}

export const ACCEPTANCE_PATH = "/conditions/accepter";
export const ACCEPTANCE_FALLBACK = "/select";

const FORBIDDEN_RETURN = /^\/(conditions|api|login)(?:[/?#]|$)/;

/** Chemin relatif sûr à reprendre après acceptation (jamais d'URL externe ni de cible qui ferait une boucle). */
export function sanitizeReturnPath(value: string | null | undefined): string {
  const path = safeInternalPath(value);
  if (!path || FORBIDDEN_RETURN.test(path)) return ACCEPTANCE_FALLBACK;
  return path;
}

export function acceptanceUrl(retour: string | null | undefined): string {
  return `${ACCEPTANCE_PATH}?retour=${encodeURIComponent(sanitizeReturnPath(retour))}`;
}
