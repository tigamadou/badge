import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { renderLegal } from "@/lib/legal/render";
import { isLegalDocumentKey } from "@/lib/legal/registry";
import { loadLegalValues } from "@/lib/legal/variables";
import { bodySchema } from "../../../schemas";
import { notFound, validationError } from "../../../errors";

export const POST = withStaffAuth<{ key: string }>(
  async (req, _ctx, extra) => {
    const { key } = await extra.params;
    if (!isLegalDocumentKey(key)) return notFound();
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error.issues);
    const { html, unknown, empty } = renderLegal(parsed.data.body, await loadLegalValues());
    return NextResponse.json({ html, unknown, empty });
  },
  { permission: "site_pages.read" },
);
