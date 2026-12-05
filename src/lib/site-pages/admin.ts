import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity-log";
import { deleteFile, MAX_UPLOAD_BYTES, uploadFile } from "@/lib/storage";
import { resolveUploadMime } from "@/lib/upload-sniff";
import { isSitePageKey, type SitePageKey } from "./registry";
import { resolveSitePage, type ResolvedSitePage } from "./resolve";
import type { SitePagePatch } from "./schema";

export type SitePageErrorCode = "NOT_FOUND" | "BAD_TYPE" | "TOO_LARGE" | "NO_IMAGE";

export class SitePageError extends Error {
  constructor(public readonly code: SitePageErrorCode) {
    super(code);
  }
}

type Actor = { userId: string; req?: NextRequest };

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function assertKey(key: string): asserts key is SitePageKey {
  if (!isSitePageKey(key)) throw new SitePageError("NOT_FOUND");
}

// Suppression en meilleur effort : un objet orphelin ne doit pas annuler la modification.
async function discardObject(storageKey: string | null | undefined): Promise<void> {
  if (!storageKey) return;
  try {
    await deleteFile(storageKey);
  } catch (err) {
    console.error("[site-pages] suppression de l'ancienne image impossible", err);
  }
}

async function audit(key: SitePageKey, actor: Actor, details: Prisma.InputJsonObject): Promise<void> {
  await logActivity({
    type: "SITE_PAGE_UPDATED",
    userId: actor.userId,
    targetId: key,
    details,
    req: actor.req,
  });
}

export async function updateSitePage(key: string, patch: SitePagePatch, actor: Actor): Promise<ResolvedSitePage> {
  assertKey(key);
  await prisma.sitePage.upsert({
    where: { key },
    create: { key, ...patch, updatedById: actor.userId },
    update: { ...patch, updatedById: actor.userId },
  });
  const values: Record<string, string> = {};
  if (patch.title !== undefined) values.title = patch.title;
  if (patch.description !== undefined) values.description = patch.description;
  await audit(key, actor, { action: "update", changedFields: Object.keys(patch), values });
  return resolveSitePage(key);
}

/** Retour aux valeurs par défaut : supprime la ligne et l'image de partage. */
export async function resetSitePage(key: string, actor: Actor): Promise<ResolvedSitePage> {
  assertKey(key);
  const row = await prisma.sitePage.findUnique({ where: { key }, select: { ogImageKey: true } });
  await prisma.sitePage.deleteMany({ where: { key } });
  await discardObject(row?.ogImageKey);
  await audit(key, actor, { action: "reset" });
  return resolveSitePage(key);
}

export async function setSitePageImage(
  key: string,
  file: { body: Buffer; mime: string },
  actor: Actor,
): Promise<ResolvedSitePage> {
  assertKey(key);
  if (file.body.length > MAX_UPLOAD_BYTES) throw new SitePageError("TOO_LARGE");
  // Le type stocké est celui des octets de tête, jamais celui annoncé par le client.
  const mime = resolveUploadMime(file.body, file.mime, "photo");
  if (!mime) throw new SitePageError("BAD_TYPE");
  const previous = await prisma.sitePage.findUnique({ where: { key }, select: { ogImageKey: true } });
  const storageKey = `site-pages/${key}/${randomUUID()}.${EXT[mime]}`;
  await uploadFile(storageKey, file.body, mime);
  await prisma.sitePage.upsert({
    where: { key },
    create: { key, ogImageKey: storageKey, updatedById: actor.userId },
    update: { ogImageKey: storageKey, updatedById: actor.userId },
  });
  await discardObject(previous?.ogImageKey);
  await audit(key, actor, { action: "image-set" });
  return resolveSitePage(key);
}

export async function removeSitePageImage(key: string, actor: Actor): Promise<ResolvedSitePage> {
  assertKey(key);
  const row = await prisma.sitePage.findUnique({ where: { key }, select: { ogImageKey: true } });
  if (!row?.ogImageKey) throw new SitePageError("NO_IMAGE");
  await prisma.sitePage.update({ where: { key }, data: { ogImageKey: null, updatedById: actor.userId } });
  await discardObject(row.ogImageKey);
  await audit(key, actor, { action: "image-removed" });
  return resolveSitePage(key);
}
