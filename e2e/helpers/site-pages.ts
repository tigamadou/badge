import { getDb } from "./db";
import { deleteFile } from "../../src/lib/storage";

// cleanupE2ETestData ne connaît pas SitePage : remise à zéro des lignes (et de leurs images)
// créées par la spec.
export async function resetSitePages(): Promise<void> {
  const rows = await getDb().sitePage.findMany({ select: { ogImageKey: true } });
  for (const row of rows) {
    if (row.ogImageKey) await deleteFile(row.ogImageKey).catch(() => undefined);
  }
  await getDb().sitePage.deleteMany();
}

export function readSitePage(key: string) {
  return getDb().sitePage.findUnique({ where: { key } });
}
