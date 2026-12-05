import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { readMaintenanceState } from "@/lib/maintenance-mode";

// Lecture interne pour le middleware (runtime edge, sans Prisma). Publique : elle ne renvoie
// que ce que la page de maintenance affiche deja. Jamais mise en cache.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await readMaintenanceState(prisma);
    return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "UNAVAILABLE" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
