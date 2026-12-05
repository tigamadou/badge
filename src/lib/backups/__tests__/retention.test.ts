import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { prisma } from "@/lib/prisma";
import { seedFactories } from "@/test/factories";
import { makeFakeBackupFtp } from "@/test/factories-backups";
import { applyRetention, purgeFailedBackups } from "../retention";
import { makeBackupRow } from "./helpers-execution";

seedFactories(7005);
const day = 86_400_000;
const now = new Date("2026-12-05T10:00:00Z");

beforeEach(() => prisma.backup.deleteMany());
afterEach(() => vi.restoreAllMocks());

async function seed() {
  const autos = [];
  for (let i = 0; i < 5; i++) {
    autos.push(
      await makeBackupRow({
        trigger: "AUTO",
        status: "DONE",
        fileName: `auto-${i}.tar`,
        createdAt: new Date(now.getTime() - (5 - i) * day),
      }),
    );
  }
  const manuals = [];
  for (let i = 0; i < 2; i++) {
    manuals.push(
      await makeBackupRow({ trigger: "MANUAL", status: "DONE", fileName: `man-${i}.tar`, createdAt: new Date(now.getTime() - 10 * day) }),
    );
  }
  const failed = await makeBackupRow({ trigger: "AUTO", status: "FAILED", createdAt: new Date(now.getTime() - 20 * day) });
  const files: Record<string, string> = {};
  for (const b of [...autos, ...manuals]) files[b.fileName!] = "x";
  return { autos, manuals, failed, ftp: makeFakeBackupFtp({ files }) };
}

describe("applyRetention", () => {
  it("supprime les AUTO DONE les plus anciennes au-dela de la retention, FTP puis ligne", async () => {
    const { autos, manuals, failed, ftp } = await seed();
    expect(await applyRetention(ftp, 3)).toEqual({ deleted: 2, failed: 0 });
    expect([...ftp.calls.remove].sort()).toEqual(["auto-0.tar", "auto-1.tar"]);
    expect([...ftp.files.keys()].sort()).toEqual(["auto-2.tar", "auto-3.tar", "auto-4.tar", "man-0.tar", "man-1.tar"]);
    const left = (await prisma.backup.findMany()).map((b) => b.id);
    expect(left).not.toContain(autos[0].id);
    expect(left).not.toContain(autos[1].id);
    expect(left).toEqual(expect.arrayContaining([autos[2].id, manuals[0].id, manuals[1].id, failed.id]));
    expect(await prisma.activityLog.count({ where: { type: "BACKUP_DELETED", targetId: autos[0].id } })).toBe(1);
    const log = await prisma.activityLog.findFirstOrThrow({ where: { type: "BACKUP_DELETED", targetId: autos[0].id } });
    expect(log.details).toEqual({ reason: "retention" });
  });

  it("un echec FTP conserve la ligne, les suivantes continuent, sans secret dans le journal", async () => {
    const { autos, ftp } = await seed();
    const remove = ftp.remove.bind(ftp);
    ftp.remove = async (n) => {
      if (n === "auto-0.tar") throw new Error("boom pw-secret");
      return remove(n);
    };
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await applyRetention(ftp, 3, ["pw-secret"])).toEqual({ deleted: 1, failed: 1 });
    expect(await prisma.backup.findUnique({ where: { id: autos[0].id } })).not.toBeNull();
    expect(await prisma.backup.findUnique({ where: { id: autos[1].id } })).toBeNull();
    expect(JSON.stringify(spy.mock.calls)).not.toContain("pw-secret");
  });

  it("erreur non Error : comptee aussi ; retention 0 traitee comme 1", async () => {
    const { ftp } = await seed();
    ftp.remove = async () => {
      throw "texte";
    };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await applyRetention(ftp, 0)).toEqual({ deleted: 0, failed: 4 });
    ftp.remove = makeFakeBackupFtp().remove;
    expect((await applyRetention(ftp, 0)).deleted).toBe(4);
    expect(await prisma.backup.count({ where: { trigger: "AUTO", status: "DONE" } })).toBe(1);
  });
});

describe("purgeFailedBackups", () => {
  it("supprime les FAILED de plus de 30 jours seulement", async () => {
    const old = await makeBackupRow({ status: "FAILED", finishedAt: new Date(now.getTime() - 31 * day) });
    const oldNoFinish = await makeBackupRow({ status: "FAILED", createdAt: new Date(now.getTime() - 31 * day) });
    const recent = await makeBackupRow({ status: "FAILED", finishedAt: new Date(now.getTime() - 29 * day) });
    const done = await makeBackupRow({ status: "DONE", finishedAt: new Date(now.getTime() - 40 * day), createdAt: new Date(now.getTime() - 40 * day) });
    const pending = await makeBackupRow({ status: "PENDING", createdAt: new Date(now.getTime() - 40 * day) });
    expect(await purgeFailedBackups(now)).toBe(2);
    const ids = (await prisma.backup.findMany()).map((b) => b.id).sort();
    expect(ids).toEqual([recent.id, done.id, pending.id].sort());
    expect(ids).not.toContain(old.id);
    expect(ids).not.toContain(oldNoFinish.id);
  });
});
