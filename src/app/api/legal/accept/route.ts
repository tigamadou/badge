import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  LegalAcceptanceError,
  acceptanceMetaFromRequest,
  getAcceptanceStatus,
  recordAcceptance,
  sanitizeReturnPath,
} from "@/lib/legal/acceptance";

const bodySchema = z.object({
  items: z
    .array(
      z.object({
        versionId: z.string().min(1).max(64),
        orgId: z.string().min(1).max(64).nullish(),
        renderedTextHash: z.string().length(64),
      }),
    )
    .max(50),
  retour: z.string().max(512).nullish(),
});

const fail = (status: number, code: string) => NextResponse.json({ code }, { status });

// Acte de l'utilisateur sur son propre compte : pas de permission du catalogue, la session suffit ; tout le reste
// (versions, organisations, propriété) est recalculé côté serveur.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id as string | undefined;
  if (!userId) return fail(401, "NOT_AUTHENTICATED");

  if (!checkRateLimit(userId, "legal-accept", { windowMs: 60_000, max: 20 }).ok) return fail(429, "RATE_LIMITED");

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "INVALID_BODY");
  const { retour } = parsed.data;
  const redirectTo = sanitizeReturnPath(retour);

  const unique = new Map<string, { versionId: string; orgId: string | null; renderedTextHash: string }>();
  for (const item of parsed.data.items) {
    const orgId = item.orgId ?? null;
    unique.set(`${item.versionId}|${orgId ?? ""}`, { versionId: item.versionId, orgId, renderedTextHash: item.renderedTextHash });
  }
  const items = [...unique.values()];
  if (items.length === 0) return fail(422, "NOTHING_TO_ACCEPT");

  const existing = await prisma.legalAcceptance.findMany({
    where: { userId, OR: items.map((i) => ({ versionId: i.versionId, scopeKey: i.orgId ?? "" })) },
    select: { versionId: true, scopeKey: true },
  });
  const done = new Set(existing.map((e) => `${e.versionId}|${e.scopeKey}`));
  const remaining = items.filter((i) => !done.has(`${i.versionId}|${i.orgId ?? ""}`));

  const status = await getAcceptanceStatus(userId);
  const allowed = [...status.blocking, ...status.upcoming];
  if (allowed.length === 0 && remaining.length > 0) return fail(422, "NOTHING_TO_ACCEPT");

  const matches = (a: (typeof allowed)[number], i: (typeof items)[number]) =>
    a.versionId === i.versionId && a.orgId === i.orgId;
  if (remaining.some((i) => !allowed.some((a) => matches(a, i)))) return fail(422, "INVALID_ITEM");
  if (status.blocking.some((b) => !items.some((i) => matches(b, i)))) return fail(422, "MISSING_ITEMS");

  const meta = acceptanceMetaFromRequest(req);
  try {
    await prisma.$transaction(async (tx) => {
      for (const item of remaining) {
        await recordAcceptance(tx, {
          userId,
          versionId: item.versionId,
          orgId: item.orgId,
          expectedHash: item.renderedTextHash,
          meta,
        });
      }
    });
  } catch (error) {
    if (!(error instanceof LegalAcceptanceError)) throw error;
    return error.code === "TEXT_CHANGED" ? fail(409, "TEXT_CHANGED") : fail(422, "INVALID_ITEM");
  }

  return NextResponse.json({ ok: true, redirectTo });
}
