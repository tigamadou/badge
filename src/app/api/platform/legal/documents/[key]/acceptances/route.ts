import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { countAcceptancesByVersion } from "@/lib/legal/publish";
import { legalErrorResponse } from "../../../errors";

export const GET = withStaffAuth<{ key: string }>(
  async (_req, _ctx, extra) => {
    const { key } = await extra.params;
    try {
      return NextResponse.json({ counts: await countAcceptancesByVersion(key) });
    } catch (err) {
      return legalErrorResponse(err);
    }
  },
  { permission: "legal.acceptances.read" },
);
