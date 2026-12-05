import { isAllowedMime, type UploadKind } from "@/lib/storage";

export type SniffedMime = "image/jpeg" | "image/png" | "image/webp" | "application/pdf";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(buf: Buffer, bytes: number[], offset = 0): boolean {
  if (buf.length < offset + bytes.length) return false;
  return bytes.every((b, i) => buf[offset + i] === b);
}

function asciiAt(buf: Buffer, text: string, offset: number): boolean {
  return startsWith(buf, [...Buffer.from(text, "latin1")], offset);
}

// Type réel d'un fichier d'après ses octets de tête ; null s'il n'est pas reconnu.
export function sniffMime(buf: Buffer): SniffedMime | null {
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(buf, PNG_SIGNATURE)) return "image/png";
  if (asciiAt(buf, "RIFF", 0) && asciiAt(buf, "WEBP", 8)) return "image/webp";
  if (asciiAt(buf, "%PDF-", 0)) return "application/pdf";
  return null;
}

// Type à stocker : le type détecté, s'il est autorisé pour ce `kind` et égal au type annoncé.
export function resolveUploadMime(buf: Buffer, declared: string, kind: UploadKind): string | null {
  const detected = sniffMime(buf);
  if (!detected || detected !== declared || !isAllowedMime(detected, kind)) return null;
  return detected;
}
