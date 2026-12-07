import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { LEGAL_VARIABLES, loadLegalValues } from "@/lib/legal/variables";

export const GET = withStaffAuth(
  async () => {
    const values = await loadLegalValues();
    const variables = LEGAL_VARIABLES.map((v) => ({
      key: v.key,
      group: v.group,
      field: v.field,
      label: v.label,
      value: values[v.key],
    }));
    return NextResponse.json({ variables });
  },
  { permission: "site_pages.read" },
);
