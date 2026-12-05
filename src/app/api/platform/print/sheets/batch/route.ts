import { NextResponse } from "next/server";
import { z } from "zod";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { GenerationError } from "@/lib/print-sheets/generations";
import { BATCH_MAX_REQUESTS, createBatchGenerations } from "@/lib/print-sheets/batch";

const id = z.string().min(1);

const bodySchema = z.object({
  layoutId: id,
  selection: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("IDS"), requestIds: z.array(id).min(1).max(BATCH_MAX_REQUESTS) }),
    // Toute la file « À traiter », résolue côté serveur (aucun identifiant envoyé, aucun plafond).
    z.object({ mode: z.literal("ALL_PENDING") }),
  ]),
});

export const POST = withStaffAuth(
  async (req, { session }) => {
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", issues: parsed.error.issues }, { status: 400 });
    }
    try {
      const report = await createBatchGenerations({ ...parsed.data, userId: session.user.id });
      return NextResponse.json(report);
    } catch (err) {
      if (err instanceof GenerationError) {
        return NextResponse.json({ error: err.code, message: err.message }, { status: err.httpStatus });
      }
      throw err;
    }
  },
  { permission: "print.sheets.generate" },
);
