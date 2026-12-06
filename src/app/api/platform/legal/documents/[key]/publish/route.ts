import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { publishVersion } from "@/lib/legal/publish";
import { isLegalDocumentKey } from "@/lib/legal/registry";
import { publishSchema } from "../../../schemas";
import { legalErrorResponse, notFound, validationError } from "../../../errors";

export const POST = withStaffAuth<{ key: string }>(
  async (req, { session }, extra) => {
    const { key } = await extra.params;
    if (!isLegalDocumentKey(key)) return notFound();
    const parsed = publishSchema(key).safeParse(await req.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error.issues);
    try {
      const result = await publishVersion(key, parsed.data, { userId: session.user.id, req });
      return NextResponse.json(result, { status: 201 });
    } catch (err) {
      return legalErrorResponse(err);
    }
  },
  { permission: "legal.publish" },
);
