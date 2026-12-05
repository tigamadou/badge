import { describe, it, expect, vi } from "vitest";
import { hasActiveBackup, fetchBackupsPage, isBackupActive, BACKUP_REFRESH_INTERVAL_MS } from "../backups-poll";

describe("hasActiveBackup", () => {
  it("vide, termines, actif", () => {
    expect(hasActiveBackup([])).toBe(false);
    expect(hasActiveBackup([{ status: "DONE" }, { status: "FAILED" }])).toBe(false);
    expect(hasActiveBackup([{ status: "DONE" }, { status: "RUNNING" }])).toBe(true);
    expect(isBackupActive({ status: "PENDING" })).toBe(true);
    expect(BACKUP_REFRESH_INTERVAL_MS).toBe(5000);
  });
});

describe("fetchBackupsPage", () => {
  const result = { backups: [], total: 0, page: 2, pageSize: 10, totalPages: 1 };

  it("succes : URL exacte", async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, json: async () => result });
    expect(await fetchBackupsPage(2, 10, f as never)).toEqual(result);
    expect(f).toHaveBeenCalledWith("/api/platform/backups?page=2&pageSize=10");
  });

  it("500 et rejet reseau : null", async () => {
    expect(await fetchBackupsPage(1, 10, vi.fn().mockResolvedValue({ ok: false }) as never)).toBeNull();
    expect(await fetchBackupsPage(1, 10, vi.fn().mockRejectedValue(new Error("net")) as never)).toBeNull();
  });
});
