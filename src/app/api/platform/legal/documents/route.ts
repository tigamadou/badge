import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { listDocumentOverview } from "@/lib/legal/publish";

export const GET = withStaffAuth(
  async () => NextResponse.json({ documents: await listDocumentOverview() }),
  { permission: "site_pages.read" },
);
