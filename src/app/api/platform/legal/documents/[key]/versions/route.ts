import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { listVersionDtos } from "@/lib/legal/publish";
import { legalErrorResponse } from "../../../errors";

export const GET = withStaffAuth<{ key: string }>(
  async (_req, _ctx, extra) => {
    const { key } = await extra.params;
    try {
      return NextResponse.json({ versions: await listVersionDtos(key) });
    } catch (err) {
      return legalErrorResponse(err);
    }
  },
  { permission: "site_pages.read" },
);
