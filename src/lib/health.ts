import type { PrismaClient } from "@prisma/client";

export type HealthResult = { httpStatus: 200 | 503; body: { status: "ok" | "error" } };

/**
 * Etat de sante de l'application pour le healthcheck Docker (spec 41) : la base repond-elle ?
 * Aucune donnee ni version exposee : seul `status` est renvoye.
 */
export async function checkHealth(db: Pick<PrismaClient, "$queryRaw">): Promise<HealthResult> {
  try {
    await db.$queryRaw`SELECT 1`;
    return { httpStatus: 200, body: { status: "ok" } };
  } catch {
    return { httpStatus: 503, body: { status: "error" } };
  }
}
