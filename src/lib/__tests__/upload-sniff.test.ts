import { describe, it, expect } from "vitest";
import { sniffMime, resolveUploadMime } from "@/lib/upload-sniff";
import { sampleBytes } from "@/test/upload-bytes";

describe("sniffMime", () => {
  it.each(["image/jpeg", "image/png", "image/webp", "application/pdf"] as const)(
    "détecte %s",
    (mime) => {
      expect(sniffMime(sampleBytes(mime))).toBe(mime);
    },
  );

  it("retourne null pour un tampon vide ou trop court", () => {
    expect(sniffMime(Buffer.alloc(0))).toBeNull();
    expect(sniffMime(Buffer.from([0xff, 0xd8]))).toBeNull();
    expect(sniffMime(Buffer.from("RIFF"))).toBeNull();
  });

  it("retourne null pour du HTML déguisé", () => {
    expect(sniffMime(Buffer.from("<html><script>alert(1)</script></html>"))).toBeNull();
  });

  it("refuse un RIFF qui n'est pas du WebP (WAV)", () => {
    const wav = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WAVEfmt ")]);
    expect(sniffMime(wav)).toBeNull();
  });
});

describe("resolveUploadMime", () => {
  it("retourne le type détecté quand il est annoncé et autorisé", () => {
    expect(resolveUploadMime(sampleBytes("image/png"), "image/png", "photo")).toBe("image/png");
    expect(resolveUploadMime(sampleBytes("application/pdf"), "application/pdf", "document")).toBe(
      "application/pdf",
    );
  });

  it("refuse le PDF en photo", () => {
    expect(resolveUploadMime(sampleBytes("application/pdf"), "application/pdf", "photo")).toBeNull();
  });

  it("refuse un type annoncé différent du type détecté", () => {
    expect(resolveUploadMime(sampleBytes("image/png"), "image/jpeg", "photo")).toBeNull();
  });

  it("refuse du HTML annoncé image/png et des octets vides", () => {
    expect(resolveUploadMime(Buffer.from("<html>"), "image/png", "photo")).toBeNull();
    expect(resolveUploadMime(Buffer.alloc(0), "image/png", "photo")).toBeNull();
  });
});
