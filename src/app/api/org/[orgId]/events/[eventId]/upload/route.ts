import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { withEventAuth } from "@/lib/with-event-auth";
import { checkIdPhotoBuffer } from "@/lib/event-image-compliance";
import {
  uploadFile,
  MAX_UPLOAD_BYTES,
  eventPhotoKey,
  eventIdDocumentKey,
} from "@/lib/storage";
import { resolveUploadMime } from "@/lib/upload-sniff";

// v4 Task 5.4 : upload photo/piece d'identite lors d'une inscription creee par un
// admin d'evenement. Fonctionne meme si les inscriptions publiques sont fermees
// (requireRegistrationOpen non commande). Reserve a qui peut creer une inscription (registration.create).
const EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

export const POST = withEventAuth({ permission: "registration.create" }, async (req, { eventId }) => {
  const kind = new URL(req.url).searchParams.get("kind");
  if (kind !== "photo" && kind !== "document") {
    return NextResponse.json({ error: "Type de fichier invalide", code: "BAD_KIND" }, { status: 400 });
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: "Fichier manquant", code: "NO_FILE" }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "Fichier trop volumineux (5 Mo max)", code: "TOO_LARGE" },
      { status: 413 },
    );
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  // Le type stocke est celui des octets de tete, jamais celui annonce par le client.
  const mime = resolveUploadMime(buffer, file.type, kind);
  if (!mime) {
    return NextResponse.json({ error: "Type interdit", code: "BAD_TYPE" }, { status: 415 });
  }
  if (kind === "photo") {
    const rejected = checkIdPhotoBuffer(buffer, mime);
    if (rejected) return rejected;
  }
  // mime est restreint aux cles de EXT par resolveUploadMime.
  const filename = `${randomUUID()}${EXT[mime]}`;
  const storageKey =
    kind === "photo" ? eventPhotoKey(eventId, filename) : eventIdDocumentKey(eventId, filename);
  await uploadFile(storageKey, buffer, mime);
  return NextResponse.json({ storageKey });
});
