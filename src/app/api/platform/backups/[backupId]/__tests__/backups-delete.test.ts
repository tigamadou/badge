import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { overrideBackupFtp } from "@/lib/backups/ftp";
import { makeStaff, makeUser } from "@/test/factories";
import { makeBackup, makeBackupSettings, makeFakeBackupFtp, fakeBackupFtpFactory } from "@/test/factories-backups";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { getServerSession } from "next-auth";
import { DELETE } from "../route";

const PASSWORD = "Pw-Delete-Unique-5";
const FILE = "badge-20261205-100000.tar";

const call = (id: string) =>
  DELETE(new NextRequest(`http://localhost/api/platform/backups/${id}`, { method: "DELETE" }), {
    params: Promise.resolve({ backupId: id }),
  });

async function as(role: "SUPER_ADMIN" | "STAFF_ADMIN") {
  const u = await makeStaff(role);
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id, email: u.email, isStaff: true } } as never);
  return u;
}
const audits = () => prisma.activityLog.findMany({ where: { type: "BACKUP_DELETED" } });
const exists = async (id: string) => (await prisma.backup.count({ where: { id } })) === 1;

beforeEach(async () => {
  vi.mocked(getServerSession).mockReset();
  await prisma.activityLog.deleteMany({ where: { type: "BACKUP_DELETED" } });
  await prisma.backup.deleteMany();
  await makeBackupSettings({ ftpPassword: PASSWORD });
});
afterEach(() => overrideBackupFtp(null));

describe("DELETE /api/platform/backups/[backupId]", () => {
  it("401, 403 non staff et STAFF_ADMIN", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null as never);
    expect((await call("x")).status).toBe(401);
    const plain = await makeUser();
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: plain.id } } as never);
    expect((await call("x")).status).toBe(403);
    await as("STAFF_ADMIN");
    expect((await call("x")).status).toBe(403);
  });

  it("404 id inconnu, aucun audit", async () => {
    await as("SUPER_ADMIN");
    const res = await call("inconnu");
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("NOT_FOUND");
    expect(await audits()).toHaveLength(0);
  });

  it("fichier present : remove avant la disparition de la ligne, une ligne d'audit", async () => {
    const user = await as("SUPER_ADMIN");
    const b = await makeBackup({ fileName: FILE });
    const other = await makeBackup();
    const fake = makeFakeBackupFtp({ files: { [FILE]: "x" } });
    let existedAtRemove: boolean | null = null;
    const remove = fake.remove;
    fake.remove = async (name) => {
      existedAtRemove = await exists(b.id);
      return remove(name);
    };
    overrideBackupFtp(fakeBackupFtpFactory(fake));
    const res = await call(b.id);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(existedAtRemove).toBe(true);
    expect(fake.files.has(FILE)).toBe(false);
    expect(await exists(b.id)).toBe(false);
    expect(await exists(other.id)).toBe(true);
    const logs = await audits();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ userId: user.id, targetId: b.id });
    expect(logs[0].details).toMatchObject({ fileName: FILE, trigger: "MANUAL" });
  });

  it("fichier deja absent : ligne supprimee", async () => {
    await as("SUPER_ADMIN");
    const b = await makeBackup({ fileName: FILE });
    const fake = makeFakeBackupFtp();
    overrideBackupFtp(fakeBackupFtpFactory(fake));
    expect((await call(b.id)).status).toBe(200);
    expect(fake.calls.remove).toHaveLength(0);
    expect(await exists(b.id)).toBe(false);
  });

  it("FAILED sans fichier : aucun appel FTP", async () => {
    await as("SUPER_ADMIN");
    const b = await makeBackup({ status: "FAILED", fileName: null, sizeBytes: null });
    const fake = makeFakeBackupFtp();
    overrideBackupFtp(fakeBackupFtpFactory(fake));
    expect((await call(b.id)).status).toBe(200);
    expect(fake.calls.size).toHaveLength(0);
    expect(await exists(b.id)).toBe(false);
  });

  it("PENDING et RUNNING : 409, ligne et audit inchanges", async () => {
    await as("SUPER_ADMIN");
    for (const status of ["PENDING", "RUNNING"] as const) {
      const b = await makeBackup({ status, fileName: null, sizeBytes: null });
      const res = await call(b.id);
      expect(res.status).toBe(409);
      expect((await res.json()).error).toBe("BACKUP_IN_PROGRESS");
      expect(await exists(b.id)).toBe(true);
    }
    expect(await audits()).toHaveLength(0);
  });

  it("FTP non configure : 422, ligne conservee", async () => {
    await as("SUPER_ADMIN");
    await prisma.backupSettings.deleteMany();
    const b = await makeBackup({ fileName: FILE });
    expect((await call(b.id)).status).toBe(422);
    expect(await exists(b.id)).toBe(true);
  });

  it("FTP injoignable : 502 sans secret, ligne conservee, pas d'audit", async () => {
    await as("SUPER_ADMIN");
    const b = await makeBackup({ fileName: FILE });
    overrideBackupFtp(
      fakeBackupFtpFactory(makeFakeBackupFtp({ files: { [FILE]: "x" }, failOn: { remove: new Error(`pw ${PASSWORD}`) } })),
    );
    const res = await call(b.id);
    const text = await res.text();
    expect(res.status).toBe(502);
    expect(text).not.toContain(PASSWORD);
    expect(await exists(b.id)).toBe(true);
    expect(await audits()).toHaveLength(0);
  });

  it("ligne disparue entre la lecture et la suppression : l'audit porte des details nuls", async () => {
    await as("SUPER_ADMIN");
    const lib = await import("@/lib/backups/backups");
    const spy = vi.spyOn(lib, "deleteBackup").mockResolvedValueOnce(undefined);
    expect((await call("fantome")).status).toBe(200);
    spy.mockRestore();
    expect((await audits())[0].details).toMatchObject({ fileName: null, trigger: null });
  });
});
