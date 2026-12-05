import { NextResponse } from "next/server";
import { Readable, Transform, pipeline } from "node:stream";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getBackupSettings, isFtpConfigured } from "@/lib/backups/settings";
import { connectBackupFtp, type BackupFtp } from "@/lib/backups/ftp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FTP_UNREACHABLE = {
  error: "FTP_UNREACHABLE",
  message: "Le serveur FTP est injoignable ou refuse la lecture du fichier.",
};
const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

// Verifie que le flux relaye a bien la taille annoncee : un fichier tronque fait echouer la reponse.
function sizeGuard(expected: number): Transform {
  let received = 0;
  return new Transform({
    transform(chunk: Buffer, _enc, cb) {
      received += chunk.length;
      cb(null, chunk);
    },
    flush(cb) {
      cb(received === expected ? null : new Error(`taille recue ${received} au lieu de ${expected}`));
    },
  });
}

export const GET = withStaffAuth<{ backupId: string }>(
  async (req, { session }, { params }) => {
    const { backupId } = await params;
    const backup = await prisma.backup.findUnique({ where: { id: backupId } });
    if (!backup) return NextResponse.json({ error: "NOT_FOUND", message: "Sauvegarde introuvable." }, { status: 404 });
    if (backup.status !== "DONE" || !backup.fileName) {
      return NextResponse.json(
        { error: "BACKUP_NOT_READY", message: "Cette sauvegarde n'a pas de fichier disponible." },
        { status: 409 },
      );
    }
    const settings = await getBackupSettings();
    if (!settings || !isFtpConfigured(settings)) {
      return NextResponse.json(
        { error: "FTP_NOT_CONFIGURED", message: "Le serveur FTP n'est pas configuré." },
        { status: 422 },
      );
    }

    const fileName = backup.fileName;
    let ftp: BackupFtp;
    try {
      ftp = await connectBackupFtp(settings);
    } catch {
      return NextResponse.json(FTP_UNREACHABLE, { status: 502 });
    }

    let size: number | null;
    let source: Readable;
    try {
      size = await ftp.size(fileName);
      if (size !== null) source = await ftp.download(fileName);
    } catch {
      await ftp.close();
      return NextResponse.json(FTP_UNREACHABLE, { status: 502 });
    }
    if (size === null) {
      await ftp.close();
      return NextResponse.json(
        { error: "FILE_MISSING", message: "Le fichier a disparu du serveur FTP." },
        { status: 410 },
      );
    }

    try {
      await logActivity({
        type: "BACKUP_DOWNLOADED",
        userId: session.user.id,
        targetId: backup.id,
        details: { fileName },
        req,
      });
    } catch (err) {
      source!.destroy();
      await ftp.close();
      throw err;
    }

    const guard = sizeGuard(size);
    // La connexion se ferme une fois, a la fin, a l'erreur ou quand le client annule.
    pipeline(source!, guard, () => void ftp.close());

    const safeName = SAFE_NAME.test(fileName) ? fileName : "badge.tar";
    return new Response(Readable.toWeb(guard) as ReadableStream<Uint8Array>, {
      status: 200,
      headers: {
        "Content-Type": "application/x-tar",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(size),
        "Cache-Control": "no-store",
      },
    });
  },
  { permission: "backups.manage" },
);
