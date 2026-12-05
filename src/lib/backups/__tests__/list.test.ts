import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/prisma";
import { makeBackup, makeBackupSettings } from "@/test/factories-backups";
import { listBackups, getBackupRow, publicBackupError, BACKUP_ERROR_MAX } from "../list";

beforeEach(async () => {
  await prisma.backup.deleteMany();
  await prisma.backupSettings.deleteMany();
});

describe("listBackups", () => {
  it("base vide", async () => {
    expect(await listBackups({ page: 3, pageSize: 10 })).toEqual({
      backups: [],
      total: 0,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    });
  });

  it("trie du plus recent au plus ancien et pagine, page trop haute ramenee a la derniere", async () => {
    const base = Date.parse("2026-01-01T00:00:00Z");
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) {
      ids.push((await makeBackup({ createdAt: new Date(base + i * 1000) })).id);
    }
    const first = await listBackups({ page: 1, pageSize: 10 });
    expect(first.total).toBe(12);
    expect(first.totalPages).toBe(2);
    expect(first.backups.map((b) => b.id)).toEqual(ids.slice(2).reverse());
    const last = await listBackups({ page: 99, pageSize: 10 });
    expect(last.page).toBe(2);
    expect(last.backups.map((b) => b.id)).toEqual(ids.slice(0, 2).reverse());
  });

  it("departage par id a date egale", async () => {
    const at = new Date("2026-02-01T00:00:00Z");
    const a = await makeBackup({ createdAt: at });
    const b = await makeBackup({ createdAt: at });
    const { backups } = await listBackups({ page: 1, pageSize: 10 });
    expect(backups.map((x) => x.id)).toEqual([a.id, b.id].sort().reverse());
  });

  it("forme de ligne : duree, taille en nombre, aucun champ interne", async () => {
    await makeBackup({
      startedAt: new Date("2026-03-01T10:00:00Z"),
      finishedAt: new Date("2026-03-01T10:00:42Z"),
      sizeBytes: BigInt(5_000_000_000),
      lockedBy: "w1",
      heartbeatAt: new Date(),
      attempts: 2,
    });
    const { backups } = await listBackups({ page: 1, pageSize: 10 });
    expect(backups[0]).toMatchObject({ durationMs: 42_000, sizeBytes: 5_000_000_000, trigger: "MANUAL", status: "DONE" });
    expect(Object.keys(backups[0]).sort()).toEqual(
      ["createdAt", "durationMs", "error", "fileName", "finishedAt", "id", "sizeBytes", "startedAt", "status", "trigger"],
    );
  });

  it("duree et taille nulles quand les donnees manquent", async () => {
    await makeBackup({ status: "PENDING", fileName: null, sizeBytes: null, startedAt: null, finishedAt: null });
    const { backups } = await listBackups({ page: 1, pageSize: 10 });
    expect(backups[0]).toMatchObject({ durationMs: null, sizeBytes: null, startedAt: null, finishedAt: null });
  });

  it("n'expose pas le mot de passe FTP dans l'erreur, ne cree pas les reglages", async () => {
    await makeBackupSettings({ ftpPassword: "Secret-Pw-123" });
    await makeBackup({ status: "FAILED", error: "refus Secret-Pw-123\nsuite interne" });
    const { backups } = await listBackups({ page: 1, pageSize: 10 });
    expect(backups[0].error).toBe("refus *** suite interne");
    await prisma.backupSettings.deleteMany();
    await listBackups({ page: 1, pageSize: 10 });
    expect(await prisma.backupSettings.count()).toBe(0);
  });
});

describe("publicBackupError", () => {
  it("null, bornee, vide devient null", () => {
    expect(publicBackupError(null, "")).toBeNull();
    expect(publicBackupError("x".repeat(1000), "")).toHaveLength(BACKUP_ERROR_MAX);
    expect(publicBackupError("\n  \n", "")).toBeNull();
  });
});

describe("getBackupRow", () => {
  it("renvoie la ligne ou null", async () => {
    const b = await makeBackup();
    expect((await getBackupRow(b.id))?.id).toBe(b.id);
    expect(await getBackupRow("inconnu")).toBeNull();
  });
});
