import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { cancelVersion } from "@/lib/legal/publish";
import { legalErrorResponse, notFound, parseVersionNumber } from "../../../../../errors";

export const POST = withStaffAuth<{ key: string; number: string }>(
  async (req, { session }, extra) => {
    const { key, number } = await extra.params;
    const n = parseVersionNumber(number);
    if (n === null) return notFound();
    try {
      return NextResponse.json({ version: await cancelVersion(key, n, { userId: session.user.id, req }) });
    } catch (err) {
      return legalErrorResponse(err);
    }
  },
  { permission: "legal.publish" },
);
