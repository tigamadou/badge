import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { listSitePages } from "@/lib/site-pages/resolve";

export const GET = withStaffAuth(
  async () => NextResponse.json({ pages: await listSitePages() }),
  { permission: "site_pages.read" },
);
