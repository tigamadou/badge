import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { parseListPage } from "@/lib/list-query";
import { listBackups } from "@/lib/backups/list";

export const dynamic = "force-dynamic";

export const GET = withStaffAuth(
  async (req) => {
    const { page, pageSize } = parseListPage(req.nextUrl.searchParams);
    return NextResponse.json(await listBackups({ page, pageSize }));
  },
  { permission: "backups.read" },
);
