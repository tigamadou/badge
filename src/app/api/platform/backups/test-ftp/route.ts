import { NextResponse } from "next/server";
import { z } from "zod";

import { withStaffAuth } from "@/lib/with-staff-auth";
import { logActivity } from "@/lib/activity-log";
import { getBackupSettings, isFtpConfigured, recordFtpCheck } from "@/lib/backups/settings";
import { checkBackupFtp } from "@/lib/backups/ftp";

const bodySchema = z.object({}).strict();

// Teste toujours les reglages enregistres, jamais un corps de requete.
export const POST = withStaffAuth(
  async (req, { session }) => {
    const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", issues: parsed.error.issues }, { status: 400 });
    }

    const settings = await getBackupSettings();
    if (!settings || !isFtpConfigured(settings)) {
      return NextResponse.json({ error: "FTP_NOT_CONFIGURED" }, { status: 409 });
    }

    const result = await checkBackupFtp(settings);
    const error = result.ok ? null : result.error;
    const row = await recordFtpCheck({ ok: result.ok, error });
    await logActivity({
      type: "BACKUP_FTP_TESTED",
      userId: session.user.id,
      details: result.ok ? { ok: true } : { ok: false, error: result.error },
      req,
    });

    const checkedAt = row.lastCheckAt!.toISOString();
    return NextResponse.json(result.ok ? { ok: true, checkedAt } : { ok: false, error: result.error, checkedAt });
  },
  { permission: "backups.manage" },
);
