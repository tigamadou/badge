// Octets de tête minimaux valides par type, pour les tests de téléversement.
const SAMPLES: Record<string, Buffer> = {
  "image/jpeg": Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]),
  "image/png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00]),
  "image/webp": Buffer.concat([Buffer.from("RIFF"), Buffer.from([0x04, 0, 0, 0]), Buffer.from("WEBPVP8 ")]),
  "application/pdf": Buffer.from("%PDF-1.4\n%%EOF\n"),
};

export function sampleBytes(mime: "image/jpeg" | "image/png" | "image/webp" | "application/pdf"): Buffer {
  return Buffer.from(SAMPLES[mime]);
}
