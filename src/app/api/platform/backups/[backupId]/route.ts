import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { BackupError, deleteBackup } from "@/lib/backups/backups";

export const dynamic = "force-dynamic";

// deleteBackup n'ecrit aucun audit : la route journalise apres la suppression reussie.
export const DELETE = withStaffAuth<{ backupId: string }>(
  async (req, { session }, { params }) => {
    const { backupId } = await params;
    const backup = await prisma.backup.findUnique({
      where: { id: backupId },
      select: { fileName: true, trigger: true },
    });
    try {
      await deleteBackup(backupId);
    } catch (err) {
      if (err instanceof BackupError) {
        if (err.code === "BACKUP_NOT_FOUND") {
          return NextResponse.json({ error: "NOT_FOUND", message: "Sauvegarde introuvable." }, { status: 404 });
        }
        if (err.code === "BACKUP_IN_PROGRESS") {
          return NextResponse.json(
            { error: err.code, message: "Une sauvegarde en attente ou en cours ne peut pas être supprimée." },
            { status: 409 },
          );
        }
        return NextResponse.json(
          { error: err.code, message: "Le serveur FTP n'est pas configuré." },
          { status: 422 },
        );
      }
      return NextResponse.json(
        {
          error: "FTP_UNREACHABLE",
          message: "Le serveur FTP est injoignable : la sauvegarde n'a pas été supprimée.",
        },
        { status: 502 },
      );
    }
    await logActivity({
      type: "BACKUP_DELETED",
      userId: session.user.id,
      targetId: backupId,
      details: { fileName: backup?.fileName ?? null, trigger: backup?.trigger ?? null },
      req,
    });
    return NextResponse.json({ ok: true });
  },
  { permission: "backups.manage" },
);
