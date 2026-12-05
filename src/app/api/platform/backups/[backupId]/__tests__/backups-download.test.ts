import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { PassThrough } from "node:stream";
import { prisma } from "@/lib/prisma";
import * as activityLog from "@/lib/activity-log";
import { overrideBackupFtp } from "@/lib/backups/ftp";
import { makeStaff, makeUser } from "@/test/factories";
import { makeBackup, makeBackupSettings, makeFakeBackupFtp, fakeBackupFtpFactory } from "@/test/factories-backups";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { getServerSession } from "next-auth";
import { GET } from "../download/route";

const PASSWORD = "Pw-Download-Unique-9";
const FILE = "badge-20261205-100000.tar";

const call = (id: string) =>
  GET(new NextRequest(`http://localhost/api/platform/backups/${id}/download`), { params: Promise.resolve({ backupId: id }) });

async function as(role: "SUPER_ADMIN" | "STAFF_ADMIN") {
  const u = await makeStaff(role);
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id, email: u.email, isStaff: true } } as never);
  return u;
}
const audits = () => prisma.activityLog.findMany({ where: { type: "BACKUP_DOWNLOADED" } });
const tick = () => new Promise((r) => setTimeout(r, 20));

beforeEach(async () => {
  vi.mocked(getServerSession).mockReset();
  await prisma.activityLog.deleteMany({ where: { type: "BACKUP_DOWNLOADED" } });
  await prisma.backup.deleteMany();
  await makeBackupSettings({ ftpPassword: PASSWORD });
});
afterEach(() => {
  overrideBackupFtp(null);
  vi.restoreAllMocks();
});

describe("garde et etats", () => {
  it("401, 403 non staff et STAFF_ADMIN", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null as never);
    expect((await call("x")).status).toBe(401);
    const plain = await makeUser();
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: plain.id } } as never);
    expect((await call("x")).status).toBe(403);
    await as("STAFF_ADMIN");
    expect((await call("x")).status).toBe(403);
  });

  it("404 id inconnu", async () => {
    await as("SUPER_ADMIN");
    expect((await call("inconnu")).status).toBe(404);
  });

  it("409 pour PENDING, RUNNING, FAILED et DONE sans fichier", async () => {
    await as("SUPER_ADMIN");
    for (const data of [
      { status: "PENDING" as const },
      { status: "RUNNING" as const },
      { status: "FAILED" as const },
      { status: "DONE" as const, fileName: null },
    ]) {
      const b = await makeBackup(data);
      const res = await call(b.id);
      expect(res.status).toBe(409);
      expect((await res.json()).error).toBe("BACKUP_NOT_READY");
    }
  });

  it("422 sans FTP configure", async () => {
    await as("SUPER_ADMIN");
    await prisma.backupSettings.deleteMany();
    const b = await makeBackup({ fileName: FILE });
    expect((await call(b.id)).status).toBe(422);
  });

  it("410 quand le fichier est absent : connexion fermee, aucun audit", async () => {
    await as("SUPER_ADMIN");
    const fake = makeFakeBackupFtp();
    overrideBackupFtp(fakeBackupFtpFactory(fake));
    const b = await makeBackup({ fileName: FILE });
    const res = await call(b.id);
    expect(res.status).toBe(410);
    expect((await res.json()).error).toBe("FILE_MISSING");
    expect(fake.calls.close).toBe(1);
    expect(await audits()).toHaveLength(0);
  });

  it("502 si la connexion echoue, sans fuite du mot de passe", async () => {
    await as("SUPER_ADMIN");
    overrideBackupFtp(
      fakeBackupFtpFactory(makeFakeBackupFtp({ failOn: { connect: new Error(`login ${PASSWORD} refuse`) } })),
    );
    const b = await makeBackup({ fileName: FILE });
    const res = await call(b.id);
    const text = await res.text();
    expect(res.status).toBe(502);
    expect(text).not.toContain(PASSWORD);
    expect(JSON.parse(text).error).toBe("FTP_UNREACHABLE");
  });

  it("502 si size ou download echoue : connexion fermee", async () => {
    await as("SUPER_ADMIN");
    const b = await makeBackup({ fileName: FILE });
    for (const op of ["size", "download"] as const) {
      const fake = makeFakeBackupFtp({ files: { [FILE]: "abc" }, failOn: { [op]: new Error(`x ${PASSWORD}`) } });
      overrideBackupFtp(fakeBackupFtpFactory(fake));
      const res = await call(b.id);
      expect(res.status).toBe(502);
      expect(await res.text()).not.toContain(PASSWORD);
      expect(fake.calls.close).toBe(1);
    }
    expect(await audits()).toHaveLength(0);
  });
});

describe("succes et flux", () => {
  it("en-tetes exacts et audit sans secret", async () => {
    const user = await as("SUPER_ADMIN");
    const fake = makeFakeBackupFtp({ files: { [FILE]: "contenu-tar" } });
    overrideBackupFtp(fakeBackupFtpFactory(fake));
    const b = await makeBackup({ fileName: FILE });
    const res = await call(b.id);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/x-tar");
    expect(res.headers.get("Content-Disposition")).toBe(`attachment; filename="${FILE}"`);
    expect(res.headers.get("Content-Length")).toBe(String("contenu-tar".length));
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.text()).toBe("contenu-tar");
    await tick();
    expect(fake.calls.close).toBe(1);
    const logs = await audits();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ userId: user.id, targetId: b.id });
    expect(JSON.stringify(logs[0].details)).not.toContain(PASSWORD);
  });

  it("nom de fichier non sur remplace dans l'en-tete", async () => {
    await as("SUPER_ADMIN");
    const odd = 'a"b.tar';
    overrideBackupFtp(fakeBackupFtpFactory(makeFakeBackupFtp({ files: { [odd]: "z" } })));
    const b = await makeBackup({ fileName: odd });
    const res = await call(b.id);
    expect(res.headers.get("Content-Disposition")).toBe('attachment; filename="badge.tar"');
    await res.text();
  });

  it("flux : le premier fragment arrive avant la fin de la source, puis fermeture", async () => {
    await as("SUPER_ADMIN");
    const fake = makeFakeBackupFtp({ files: { [FILE]: "abcdef" } });
    const source = new PassThrough();
    fake.download = async () => source;
    overrideBackupFtp(fakeBackupFtpFactory(fake));
    const b = await makeBackup({ fileName: FILE });
    const res = await call(b.id);
    const reader = res.body!.getReader();
    source.write(Buffer.from("abc"));
    const first = await reader.read();
    expect(Buffer.from(first.value!).toString()).toBe("abc");
    expect(fake.calls.close).toBe(0);
    source.end(Buffer.from("def"));
    let rest = "";
    for (;;) {
      const r = await reader.read();
      if (r.done) break;
      rest += Buffer.from(r.value).toString();
    }
    expect(rest).toBe("def");
    await tick();
    expect(fake.calls.close).toBe(1);
  });

  it("taille recue differente de la taille annoncee : le flux echoue", async () => {
    await as("SUPER_ADMIN");
    const fake = makeFakeBackupFtp({ files: { [FILE]: "abcdef" } });
    fake.download = async () => {
      const s = new PassThrough();
      s.end(Buffer.from("abc"));
      return s;
    };
    overrideBackupFtp(fakeBackupFtpFactory(fake));
    const b = await makeBackup({ fileName: FILE });
    const res = await call(b.id);
    await expect(res.text()).rejects.toThrow();
    await tick();
    expect(fake.calls.close).toBe(1);
  });

  it("erreur de la source en cours de route : le flux echoue et la connexion se ferme", async () => {
    await as("SUPER_ADMIN");
    const fake = makeFakeBackupFtp({ files: { [FILE]: "abcdef" } });
    const source = new PassThrough();
    fake.download = async () => source;
    overrideBackupFtp(fakeBackupFtpFactory(fake));
    const b = await makeBackup({ fileName: FILE });
    const res = await call(b.id);
    const reader = res.body!.getReader();
    source.write(Buffer.from("abc"));
    await reader.read();
    source.destroy(new Error("coupure"));
    await expect(reader.read()).rejects.toThrow();
    await tick();
    expect(fake.calls.close).toBe(1);
  });

  it("annulation du client : source detruite et connexion fermee", async () => {
    await as("SUPER_ADMIN");
    const fake = makeFakeBackupFtp({ files: { [FILE]: "abcdef" } });
    const source = new PassThrough();
    fake.download = async () => source;
    overrideBackupFtp(fakeBackupFtpFactory(fake));
    const b = await makeBackup({ fileName: FILE });
    const res = await call(b.id);
    const reader = res.body!.getReader();
    source.write(Buffer.from("abc"));
    await reader.read();
    await reader.cancel();
    await tick();
    expect(source.destroyed).toBe(true);
    expect(fake.calls.close).toBe(1);
  });

  it("echec de l'audit : source detruite, connexion fermee, erreur remontee", async () => {
    await as("SUPER_ADMIN");
    const fake = makeFakeBackupFtp({ files: { [FILE]: "abc" } });
    const source = new PassThrough();
    fake.download = async () => source;
    overrideBackupFtp(fakeBackupFtpFactory(fake));
    vi.spyOn(activityLog, "logActivity").mockRejectedValueOnce(new Error("audit"));
    const b = await makeBackup({ fileName: FILE });
    await expect(call(b.id)).rejects.toThrow("audit");
    expect(source.destroyed).toBe(true);
    expect(fake.calls.close).toBe(1);
  });
});
