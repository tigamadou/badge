import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { getVersionDto } from "@/lib/legal/publish";
import { legalErrorResponse, notFound, parseVersionNumber } from "../../../../errors";

export const GET = withStaffAuth<{ key: string; number: string }>(
  async (_req, _ctx, extra) => {
    const { key, number } = await extra.params;
    const n = parseVersionNumber(number);
    if (n === null) return notFound();
    try {
      return NextResponse.json({ version: await getVersionDto(key, n) });
    } catch (err) {
      return legalErrorResponse(err);
    }
  },
  { permission: "site_pages.read" },
);
