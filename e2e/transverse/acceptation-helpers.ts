import { createHash } from "node:crypto";
import { expect, type Locator, type Page } from "@playwright/test";
import { getDb } from "../helpers/db";

// Numéros élevés pour ne pas heurter d'éventuelles versions existantes ; tout ce que ce fichier crée
// est retrouvé par ce plancher (versions) et par le marqueur (textes rendus), puis supprimé.
const FIRST_NUMBER = 9000;
const MARKER = "E2E-ACCEPT";

type Key = "terms" | "service-terms";

export async function seedLegalVersion(opts: {
  key: Key;
  offset: number;
  change?: "INITIAL" | "MAJOR" | "MINOR";
  effectiveInDays?: number;
  body?: string;
}) {
  const effectiveAt = new Date(Date.now() + (opts.effectiveInDays ?? -1) * 24 * 3600 * 1000);
  return getDb().legalDocumentVersion.create({
    data: {
      documentKey: opts.key,
      number: FIRST_NUMBER + opts.offset,
      body: opts.body ?? `## Texte ${MARKER} ${opts.key} ${opts.offset}\n\nTexte de test.`,
      change: opts.change ?? "MAJOR",
      publishedAt: new Date(Date.now() - 2 * 24 * 3600 * 1000),
      effectiveAt,
    },
  });
}

// Acceptation posée directement en base : pré-condition d'un scénario, pas une action testée.
export async function seedAcceptance(opts: { userId: string; versionId: string; orgId?: string }) {
  const prisma = getDb();
  const version = await prisma.legalDocumentVersion.findUniqueOrThrow({ where: { id: opts.versionId } });
  const content = version.body;
  const sha256 = createHash("sha256").update(content, "utf8").digest("hex");
  await prisma.legalRenderedText.upsert({ where: { sha256 }, create: { sha256, content }, update: {} });
  await prisma.legalAcceptance.create({
    data: {
      userId: opts.userId,
      versionId: opts.versionId,
      orgId: opts.orgId ?? null,
      scopeKey: opts.orgId ?? "",
      renderedTextHash: sha256,
    },
  });
}

// À appeler après `cleanupE2ETestData` ou seul : supprime les versions du fichier et leurs traces.
export async function cleanupLegal(): Promise<void> {
  const prisma = getDb();
  const versions = await prisma.legalDocumentVersion.findMany({
    where: { number: { gte: FIRST_NUMBER } },
    select: { id: true },
  });
  const ids = versions.map((v) => v.id);
  if (ids.length > 0) {
    await prisma.legalAcceptance.deleteMany({ where: { versionId: { in: ids } } });
    await prisma.legalDocumentVersion.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.legalRenderedText.deleteMany({ where: { content: { contains: MARKER }, acceptances: { none: {} } } });
}

export async function expectNoHorizontalScroll(page: Page) {
  const ok = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(ok).toBe(true);
}

// Le contrôle est visible, actif (sauf `enabled = false`) et tient dans la largeur de la fenêtre.
export async function expectUsable(locator: Locator, width: number, enabled = true) {
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeVisible();
  if (enabled) await expect(locator).toBeEnabled();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
}
