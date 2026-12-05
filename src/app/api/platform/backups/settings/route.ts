import { NextResponse } from "next/server";
import { z } from "zod";

import { withStaffAuth } from "@/lib/with-staff-auth";
import { logActivity } from "@/lib/activity-log";
import { ensureBackupSettings, toPublicBackupSettings, updateBackupSettings } from "@/lib/backups/settings";

export const GET = withStaffAuth(
  async () => {
    const row = await ensureBackupSettings();
    return NextResponse.json({ settings: toPublicBackupSettings(row) });
  },
  { permission: "backups.read" },
);

// Schema strict : tout champ inconnu (lastCheck*, id...) est refuse.
const patchSchema = z
  .object({
    ftpHost: z.string().max(255).optional(),
    ftpPort: z.number().int().min(1).max(65535).optional(),
    ftpSecure: z.boolean().optional(),
    ftpUser: z.string().max(255).optional(),
    ftpPassword: z.string().max(255).optional(),
    ftpDirectory: z.string().max(255).optional(),
    frequency: z.enum(["DISABLED", "DAILY", "WEEKLY", "MONTHLY"]).optional(),
    hour: z.number().int().min(0).max(23).optional(),
    weekday: z.number().int().min(1).max(7).optional(),
    dayOfMonth: z.number().int().min(1).max(28).optional(),
    retention: z.number().int().min(1).max(365).optional(),
  })
  .strict();

export const PATCH = withStaffAuth(
  async (req, { session }) => {
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", issues: parsed.error.issues }, { status: 400 });
    }
    const data = parsed.data;
    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "NOTHING_TO_UPDATE" }, { status: 400 });
    }

    const { row, changedFields, ftpPasswordChanged } = await updateBackupSettings(data);

    // Audit : jamais la valeur du mot de passe, seulement le fait qu'il a change.
    const values: Record<string, string | number | boolean> = { ...data };
    delete values.ftpPassword;
    await logActivity({
      type: "BACKUP_SETTINGS_UPDATED",
      userId: session.user.id,
      details: { changedFields, values, ftpPasswordChanged },
      req,
    });

    return NextResponse.json({ settings: toPublicBackupSettings(row) });
  },
  { permission: "backups.manage" },
);
