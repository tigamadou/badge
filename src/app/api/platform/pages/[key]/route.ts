import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { resetSitePage, updateSitePage } from "@/lib/site-pages/admin";
import { sitePageErrorResponse } from "@/lib/site-pages/http";
import { isSitePageKey } from "@/lib/site-pages/registry";
import { resolveSitePage } from "@/lib/site-pages/resolve";
import { sitePagePatchSchema } from "@/lib/site-pages/schema";

type Params = { key: string };

export const GET = withStaffAuth<Params>(
  async (_req, _ctx, extra) => {
    const { key } = await extra.params;
    if (!isSitePageKey(key)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ page: await resolveSitePage(key) });
  },
  { permission: "site_pages.read" },
);

export const PATCH = withStaffAuth<Params>(
  async (req, { session }, extra) => {
    const { key } = await extra.params;
    if (!isSitePageKey(key)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    const parsed = sitePagePatchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", issues: parsed.error.issues }, { status: 422 });
    }
    try {
      return NextResponse.json({ page: await updateSitePage(key, parsed.data, { userId: session.user.id, req }) });
    } catch (err) {
      return sitePageErrorResponse(err);
    }
  },
  { permission: "site_pages.update" },
);

export const DELETE = withStaffAuth<Params>(
  async (req, { session }, extra) => {
    const { key } = await extra.params;
    try {
      return NextResponse.json({ page: await resetSitePage(key, { userId: session.user.id, req }) });
    } catch (err) {
      return sitePageErrorResponse(err);
    }
  },
  { permission: "site_pages.update" },
);
