import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { prisma } from "@/lib/prisma";
import type { Permission } from "@/lib/permissions";
import { permissionDenied } from "../permission-response";
import { uploadFile, MAX_UPLOAD_BYTES, type UploadKind } from "@/lib/storage";
import { resolveUploadMime } from "@/lib/upload-sniff";

// Plan 32 : televersement plateforme (staff). `print-product` = image du catalogue
// (`print.catalog.manage`, public) ; `print-request` = fichier joint a une commande d'impression
// (`print.requests.messages.send`, prive),
// range sous `print-requests/staff/{requestId}/` : la cle est liee a la commande (parametre
// `requestId` obligatoire), donc /api/files en deduit l'evenement et le message ne peut pas
// reprendre la cle d'une autre commande.
// Erreurs alignees sur les routes d'upload existantes : 400 / 415 BAD_TYPE / 413 TOO_LARGE.
const EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

const CONTEXTS: Record<string, { kind: UploadKind; prefix: string; permission: Permission; perRequest?: boolean }> = {
  "print-product": { kind: "photo", prefix: "platform/print-products", permission: "print.catalog.manage" },
  "print-request": {
    kind: "document",
    prefix: "print-requests/staff",
    permission: "print.requests.messages.send",
    perRequest: true,
  },
};

export const POST = withStaffAuth(
  async (req, { session }) => {
    const params = new URL(req.url).searchParams;
    const name = params.get("context") ?? "";
    const context = Object.hasOwn(CONTEXTS, name) ? CONTEXTS[name] : undefined;
    if (!context) {
      return NextResponse.json({ error: "Contexte invalide", code: "BAD_CONTEXT" }, { status: 400 });
    }
    const denied = await permissionDenied(session.user.id, context.permission);
    if (denied) return denied;

    let prefix = context.prefix;
    if (context.perRequest) {
      const requestId = params.get("requestId") ?? "";
      const known = requestId ? await prisma.printRequest.findUnique({ where: { id: requestId }, select: { id: true } }) : null;
      if (!known) {
        return NextResponse.json({ error: "Commande introuvable", code: "BAD_REQUEST_ID" }, { status: 400 });
      }
      prefix = `${prefix}/${known.id}`;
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
    const mime = resolveUploadMime(buffer, file.type, context.kind);
    if (!mime) {
      return NextResponse.json({ error: "Type interdit", code: "BAD_TYPE" }, { status: 415 });
    }
    // mime est restreint aux cles de EXT par resolveUploadMime.
    const storageKey = `${prefix}/${randomUUID()}${EXT[mime]}`;
    await uploadFile(storageKey, buffer, mime);
    return NextResponse.json({ storageKey });
  },
  { permission: "platform.access" },
);
