import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { legalSettingsPatchSchema, loadLegalSettings, updateLegalSettings } from "@/lib/legal/settings";

export const GET = withStaffAuth(async () => NextResponse.json({ values: await loadLegalSettings() }), {
  permission: "settings.read",
});

const STATE_LABEL = { current: "en vigueur", upcoming: "à venir" } as const;

export const PATCH = withStaffAuth(
  async (req, { session }) => {
    const parsed = legalSettingsPatchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "INVALID_BODY", issues: parsed.error.issues }, { status: 400 });
    }
    const result = await updateLegalSettings(parsed.data, { userId: session.user.id, req });
    if (!result.ok) {
      const pages = [
        ...new Set(result.conflicts.flatMap((c) => c.pages.map((p) => `${p.label} (${STATE_LABEL[p.state]})`))),
      ];
      return NextResponse.json(
        {
          error: "LEGAL_FIELD_IN_USE",
          message: `Ce champ est utilisé par : ${pages.join(", ")}. Il ne peut pas être vidé.`,
          conflicts: result.conflicts,
        },
        { status: 409 },
      );
    }
    return NextResponse.json({ values: result.values, changed: result.changed });
  },
  { permission: "settings.legal.update" },
);
