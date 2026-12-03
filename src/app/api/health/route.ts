import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkHealth } from "@/lib/health";

// Healthcheck Docker de `app` (spec 41) : public, non journalise, jamais mis en cache.
export const dynamic = "force-dynamic";

export async function GET() {
  const { httpStatus, body } = await checkHealth(prisma);
  return NextResponse.json(body, { status: httpStatus, headers: { "Cache-Control": "no-store" } });
}
