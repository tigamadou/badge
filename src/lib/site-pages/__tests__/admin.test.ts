import { describe, it, expect, vi, afterEach } from "vitest";
import { prisma } from "@/lib/prisma";
import { getFile } from "@/lib/storage";
import * as storage from "@/lib/storage";
import { makeStaff, seedFactories } from "@/test/factories";
import { makeSitePage } from "@/test/factories-pages-seo";
import { sampleBytes } from "@/test/upload-bytes";
import { getRegistryPage } from "../registry";
import { removeSitePageImage, resetSitePage, setSitePageImage, SitePageError, updateSitePage } from "../admin";

seedFactories(8401);

afterEach(() => vi.restoreAllMocks());

const PNG = Buffer.from("89504e470d0a1a0a", "hex");

async function actor() {
  const staff = await makeStaff("SUPER_ADMIN");
  return { userId: staff.id };
}

async function lastLog(userId: string) {
  return prisma.activityLog.findFirstOrThrow({ where: { userId, type: "SITE_PAGE_UPDATED" }, orderBy: { createdAt: "desc" } });
}

async function codeOf(promise: Promise<unknown>) {
  return promise.then(
    () => null,
    (err: unknown) => (err instanceof SitePageError ? err.code : "AUTRE"),
  );
}

describe("updateSitePage", () => {
  it("clé inconnue : NOT_FOUND", async () => {
    expect(await codeOf(updateSitePage("nope", { title: "x" }, await actor()))).toBe("NOT_FOUND");
    expect(await prisma.sitePage.count({ where: { key: "nope" } })).toBe(0);
  });

  it("crée la ligne puis la met à jour (une seule ligne), avec audit", async () => {
    const who = await actor();
    const created = await updateSitePage("about", { title: "Qui sommes-nous", description: "Notre histoire" }, who);
    expect(created).toMatchObject({ title: "Qui sommes-nous", titleIsDefault: false, updatedById: who.userId });
    await updateSitePage("about", { noindex: true }, who);
    const rows = await prisma.sitePage.findMany({ where: { key: "about" } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ title: "Qui sommes-nous", noindex: true, updatedById: who.userId });
    const log = await lastLog(who.userId);
    expect(log).toMatchObject({ targetId: "about" });
    expect(log.details).toMatchObject({ action: "update", changedFields: ["noindex"], values: {} });
  });

  it("journalise les valeurs de titre et description", async () => {
    const who = await actor();
    await updateSitePage("pricing", { title: "T", description: "D" }, who);
    expect((await lastLog(who.userId)).details).toMatchObject({ action: "update", values: { title: "T", description: "D" } });
  });

  it("titre vide enregistré vide : la résolution retombe sur le défaut", async () => {
    const page = await updateSitePage("contact", { title: "" }, await actor());
    expect((await prisma.sitePage.findUniqueOrThrow({ where: { key: "contact" } })).title).toBe("");
    expect(page.title).toBe(getRegistryPage("contact").defaultTitle);
  });
});

describe("images de partage", () => {
  it.each([
    ["image/jpeg", "jpg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
  ])("accepte %s", async (mime, ext) => {
    const who = await actor();
    const page = await setSitePageImage("home", { body: sampleBytes(mime as "image/png"), mime }, who);
    expect(page.ogImagePath).toBe("/api/public/site-pages/home/og-image");
    const row = await prisma.sitePage.findUniqueOrThrow({ where: { key: "home" } });
    expect(row.ogImageKey).toMatch(new RegExp(`^site-pages/home/[0-9a-f-]{36}\\.${ext}$`));
    expect((await getFile(row.ogImageKey!)).contentType).toBe(mime);
    const log = await lastLog(who.userId);
    expect(log.details).toEqual({ action: "image-set" });
    expect(JSON.stringify(log.details)).not.toContain("site-pages/home/");
  });

  it("refuse du HTML annoncé image/png et des octets WebP annoncés PNG, sans rien stocker", async () => {
    const who = await actor();
    const upload = vi.spyOn(storage, "uploadFile");
    const html = Buffer.from("<html><script>1</script></html>");
    expect(await codeOf(setSitePageImage("home", { body: html, mime: "image/png" }, who))).toBe("BAD_TYPE");
    expect(await codeOf(setSitePageImage("home", { body: sampleBytes("image/webp"), mime: "image/png" }, who))).toBe("BAD_TYPE");
    expect(await codeOf(setSitePageImage("home", { body: Buffer.alloc(0), mime: "image/png" }, who))).toBe("BAD_TYPE");
    expect(upload).not.toHaveBeenCalled();
  });

  it("refuse un type interdit et un fichier trop gros", async () => {
    const who = await actor();
    expect(await codeOf(setSitePageImage("home", { body: PNG, mime: "application/pdf" }, who))).toBe("BAD_TYPE");
    expect(await codeOf(setSitePageImage("home", { body: PNG, mime: "image/gif" }, who))).toBe("BAD_TYPE");
    const big = Buffer.alloc(storage.MAX_UPLOAD_BYTES + 1);
    expect(await codeOf(setSitePageImage("home", { body: big, mime: "image/png" }, who))).toBe("TOO_LARGE");
    expect(await codeOf(setSitePageImage("nope", { body: PNG, mime: "image/png" }, who))).toBe("NOT_FOUND");
  });

  it("remplacement : l'ancien objet est supprimé", async () => {
    const who = await actor();
    await setSitePageImage("features", { body: PNG, mime: "image/png" }, who);
    const oldKey = (await prisma.sitePage.findUniqueOrThrow({ where: { key: "features" } })).ogImageKey!;
    await setSitePageImage("features", { body: sampleBytes("image/jpeg"), mime: "image/jpeg" }, who);
    const newKey = (await prisma.sitePage.findUniqueOrThrow({ where: { key: "features" } })).ogImageKey!;
    expect(newKey).not.toBe(oldKey);
    await expect(getFile(oldKey)).rejects.toBeDefined();
    await expect(getFile(newKey)).resolves.toBeDefined();
  });

  it("échec de suppression de l'ancien objet : modification réussie quand même", async () => {
    const who = await actor();
    await setSitePageImage("privacy", { body: PNG, mime: "image/png" }, who);
    vi.spyOn(storage, "deleteFile").mockRejectedValue(new Error("s3 down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const page = await setSitePageImage("privacy", { body: PNG, mime: "image/png" }, who);
    expect(page.ogImagePath).not.toBeNull();
    expect(console.error).toHaveBeenCalled();
  });

  it("retrait : image supprimée, NO_IMAGE sans image", async () => {
    const who = await actor();
    expect(await codeOf(removeSitePageImage("terms", who))).toBe("NO_IMAGE");
    await makeSitePage("terms");
    expect(await codeOf(removeSitePageImage("terms", who))).toBe("NO_IMAGE");
    await setSitePageImage("terms", { body: PNG, mime: "image/png" }, who);
    const key = (await prisma.sitePage.findUniqueOrThrow({ where: { key: "terms" } })).ogImageKey!;
    const page = await removeSitePageImage("terms", who);
    expect(page.ogImagePath).toBeNull();
    await expect(getFile(key)).rejects.toBeDefined();
    expect((await lastLog(who.userId)).details).toEqual({ action: "image-removed" });
    expect(await codeOf(removeSitePageImage("nope", who))).toBe("NOT_FOUND");
  });
});

describe("resetSitePage", () => {
  it("supprime la ligne et l'objet, retour aux défauts, avec audit", async () => {
    const who = await actor();
    await updateSitePage("legal-notice", { title: "Autre" }, who);
    await setSitePageImage("legal-notice", { body: PNG, mime: "image/png" }, who);
    const key = (await prisma.sitePage.findUniqueOrThrow({ where: { key: "legal-notice" } })).ogImageKey!;
    const page = await resetSitePage("legal-notice", who);
    expect(page).toMatchObject({ titleIsDefault: true, ogImagePath: null });
    expect(await prisma.sitePage.count({ where: { key: "legal-notice" } })).toBe(0);
    await expect(getFile(key)).rejects.toBeDefined();
    expect((await lastLog(who.userId)).details).toEqual({ action: "reset" });
  });

  it("sans ligne : sans erreur ; clé inconnue : NOT_FOUND", async () => {
    const who = await actor();
    await expect(resetSitePage("pricing", who)).resolves.toMatchObject({ titleIsDefault: true });
    expect(await codeOf(resetSitePage("nope", who))).toBe("NOT_FOUND");
  });
});
