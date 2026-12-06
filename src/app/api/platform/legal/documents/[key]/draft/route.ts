import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { getDraft, saveDraft } from "@/lib/legal/drafts";
import { bodySchema } from "../../../schemas";
import { legalErrorResponse, validationError } from "../../../errors";

type Params = { key: string };

export const GET = withStaffAuth<Params>(
  async (_req, _ctx, extra) => {
    const { key } = await extra.params;
    try {
      return NextResponse.json({ draft: await getDraft(key) });
    } catch (err) {
      return legalErrorResponse(err);
    }
  },
  { permission: "site_pages.read" },
);

export const PUT = withStaffAuth<Params>(
  async (req, { session }, extra) => {
    const { key } = await extra.params;
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error.issues);
    try {
      return NextResponse.json({ draft: await saveDraft(key, parsed.data.body, { userId: session.user.id, req }) });
    } catch (err) {
      return legalErrorResponse(err);
    }
  },
  { permission: "site_pages.update" },
);
