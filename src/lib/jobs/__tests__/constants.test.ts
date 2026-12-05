import { describe, it, expect } from "vitest";
import { computeRetryDelayMs } from "@/lib/jobs/constants";

describe("computeRetryDelayMs", () => {
  it.each([
    [1, 60_000],
    [2, 300_000],
    [3, 1_800_000],
    [4, 7_200_000],
    [9, 7_200_000],
  ])("computeRetryDelayMs(%i) = %i", (a, ms) => expect(computeRetryDelayMs(a)).toBe(ms));

  it("clamps attempts below 1 to the first delay", () =>
    expect(computeRetryDelayMs(0)).toBe(60_000));
});

describe("constantes de sauvegarde", () => {
  it("valeurs du contrat", async () => {
    const c = await import("@/lib/jobs/constants");
    expect(c.BACKUP_BEAT_MS).toBe(60_000);
    expect(c.BACKUP_STALE_MS).toBe(900_000);
    expect(c.BACKUP_MAX_ATTEMPTS).toEqual({ AUTO: 2, MANUAL: 1 });
    expect(c.BACKUP_SCHEDULE_INTERVAL_MS).toBe(60_000);
    expect(c.BACKUP_FAILED_RETENTION_MS).toBe(30 * 86_400_000);
  });
});
