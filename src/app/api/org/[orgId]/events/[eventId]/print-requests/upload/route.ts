import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { withEventAuth } from "@/lib/with-event-auth";
import { PrintRequestError, printRequestErrorResponse } from "@/lib/print-requests/errors";
import { uploadFile, MAX_UPLOAD_BYTES, printRequestFileKey } from "@/lib/storage";
import { resolveUploadMime } from "@/lib/upload-sniff";

// Plan 33 : fichier joint à une commande d'impression (maquette, logo, PDF). Réservé aux
// détenteurs de `print.request`. Le fil reste ouvert sur un évènement archivé (C11).
const EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

export const POST = withEventAuth(
  { permission: "print.request", allowArchived: true },
  async (req, { eventId, session }) => {
    // Le staff n'agit jamais côté organisateur (C10).
    if (session.user.isStaff) return printRequestErrorResponse(new PrintRequestError("STAFF_FORBIDDEN", 403));
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Fichier manquant", code: "NO_FILE" }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Fichier trop volumineux (5 Mo max)", code: "TOO_LARGE" },
        { status: 413 },
      );
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    // Le type stocké est celui des octets de tête, jamais celui annoncé par le client.
    const mime = resolveUploadMime(buffer, file.type, "document");
    if (!mime) {
      return NextResponse.json({ error: "Type interdit", code: "BAD_TYPE" }, { status: 415 });
    }
    // Le type est restreint aux clés de EXT par resolveUploadMime.
    const storageKey = printRequestFileKey(eventId, `${randomUUID()}${EXT[mime]}`);
    await uploadFile(storageKey, buffer, mime);
    const originalName = file.name;
    return NextResponse.json({ storageKey, originalName, size: buffer.length });
  },
);
