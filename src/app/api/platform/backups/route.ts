import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { parseListPage } from "@/lib/list-query";
import { listBackups, getBackupRow } from "@/lib/backups/list";
import { BackupError, requestBackup } from "@/lib/backups/backups";

export const dynamic = "force-dynamic";

export const GET = withStaffAuth(
  async (req) => {
    const { page, pageSize } = parseListPage(req.nextUrl.searchParams);
    return NextResponse.json(await listBackups({ page, pageSize }));
  },
  { permission: "backups.read" },
);

// requestBackup journalise BACKUP_REQUESTED : la route n'ecrit pas d'audit.
export const POST = withStaffAuth(
  async (_req, { session }) => {
    try {
      const created = await requestBackup({ trigger: "MANUAL", userId: session.user.id });
      return NextResponse.json({ backup: await getBackupRow(created.id) }, { status: 201 });
    } catch (err) {
      if (err instanceof BackupError && err.code === "BACKUP_IN_PROGRESS") {
        return NextResponse.json({ error: err.code, message: "Une sauvegarde est déjà en attente ou en cours." }, { status: 409 });
      }
      if (err instanceof BackupError && err.code === "FTP_NOT_CONFIGURED") {
        return NextResponse.json({ error: err.code, message: "Le serveur FTP n'est pas configuré." }, { status: 422 });
      }
      throw err;
    }
  },
  { permission: "backups.manage" },
);
