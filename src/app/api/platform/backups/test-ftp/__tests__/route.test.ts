import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { makeStaff, makeUser } from "@/test/factories";
import { fakeBackupFtpFactory, makeBackupSettings, makeFakeBackupFtp } from "@/test/factories-backups";
import { BackupFtpError, overrideBackupFtp } from "@/lib/backups/ftp";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { getServerSession } from "next-auth";
import { POST } from "../route";

const PASSWORD = "Pw-Test-Unique-77";
const ctx = { params: Promise.resolve({}) };

async function as(role: "SUPER_ADMIN" | "STAFF_ADMIN") {
  const u = await makeStaff(role);
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id, email: u.email, isStaff: true } } as never);
  return u;
}
const post = (body: unknown = {}) =>
  POST(
    new NextRequest("http://localhost/api/platform/backups/test-ftp", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    }),
    ctx,
  );
const row = () => prisma.backupSettings.findUniqueOrThrow({ where: { id: "singleton" } });
const audits = () => prisma.activityLog.findMany({ where: { type: "BACKUP_FTP_TESTED" } });

beforeEach(async () => {
  vi.mocked(getServerSession).mockReset();
  await prisma.backupSettings.deleteMany();
});
afterEach(() => overrideBackupFtp(null));

describe("POST /api/platform/backups/test-ftp", () => {
  it("401 sans session, 403 non staff et STAFF_ADMIN", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null as never);
    expect((await post()).status).toBe(401);
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: (await makeUser()).id } } as never);
    expect((await post()).status).toBe(403);
    await as("STAFF_ADMIN");
    expect((await post()).status).toBe(403);
  });

  it.each([
    ["sans ligne", null],
    ["hote vide", { ftpHost: "" }],
    ["utilisateur vide", { ftpUser: "" }],
    ["mot de passe vide", { ftpPassword: "" }],
  ])("409 %s : faux jamais appele, aucun audit", async (_n, data) => {
    await as("SUPER_ADMIN");
    const fake = makeFakeBackupFtp();
    const factory = vi.fn(fakeBackupFtpFactory(fake));
    overrideBackupFtp(factory);
    if (data) await makeBackupSettings(data);
    const res = await post();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("FTP_NOT_CONFIGURED");
    expect(factory).not.toHaveBeenCalled();
    expect(await audits()).toHaveLength(0);
  });

  it("succes : memorise, audite, teste les reglages enregistres, ferme", async () => {
    await as("SUPER_ADMIN");
    const saved = await makeBackupSettings({ ftpDirectory: "/mon-dossier" });
    const fake = makeFakeBackupFtp();
    const factory = vi.fn(fakeBackupFtpFactory(fake));
    overrideBackupFtp(factory);
    const res = await post();
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, checkedAt: expect.any(String) });
    expect(factory.mock.calls[0][0]).toMatchObject({ ftpHost: saved.ftpHost, ftpDirectory: "/mon-dossier" });
    expect(fake.calls.check).toBe(1);
    expect(fake.calls.close).toBe(1);
    expect(await row()).toMatchObject({ lastCheckOk: true, lastCheckError: null });
    expect((await row()).lastCheckAt).toBeInstanceOf(Date);
    expect((await audits())[0].details).toEqual({ ok: true });
  });

  it.each([
    ["connexion", new BackupFtpError("connect", "Connexion au serveur FTP impossible"), "connect"],
    ["authentification", new BackupFtpError("auth", "Identifiant ou mot de passe refusé"), "connect"],
    ["dossier", new BackupFtpError("directory", "Dossier distant inaccessible"), "connect"],
    ["ecriture", new BackupFtpError("write", "Écriture impossible dans le dossier"), "check"],
  ])("echec a l'etape %s : resultat, pas erreur serveur", async (_n, err, where) => {
    await as("SUPER_ADMIN");
    await makeBackupSettings();
    const fake = makeFakeBackupFtp({ failOn: where === "connect" ? { connect: err } : { check: err } });
    overrideBackupFtp(fakeBackupFtpFactory(fake));
    const res = await post({});
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: false, error: err.message });
    expect(await row()).toMatchObject({ lastCheckOk: false, lastCheckError: err.message });
    expect((await audits())[0].details).toEqual({ ok: false, error: err.message });
    expect(fake.calls.close).toBe(where === "connect" ? 0 : 1);
  });

  it("le mot de passe n'apparait ni dans la reponse, ni en base, ni dans l'audit", async () => {
    await as("SUPER_ADMIN");
    await makeBackupSettings({ ftpPassword: PASSWORD });
    overrideBackupFtp(fakeBackupFtpFactory(makeFakeBackupFtp({ failOn: { check: new Error(`refus ${PASSWORD}`) } })));
    const res = await post();
    const text = await res.text();
    expect(text).toContain("refus ***");
    expect(text).not.toContain(PASSWORD);
    expect((await row()).lastCheckError).not.toContain(PASSWORD);
    expect(JSON.stringify((await audits())[0].details)).not.toContain(PASSWORD);
  });

  it("corps non vide : 400", async () => {
    await as("SUPER_ADMIN");
    await makeBackupSettings();
    expect((await post({ ftpHost: "autre.test" })).status).toBe(400);
    expect(await audits()).toHaveLength(0);
  });

  it("corps absent ou non JSON : traite comme vide", async () => {
    await as("SUPER_ADMIN");
    await makeBackupSettings();
    overrideBackupFtp(fakeBackupFtpFactory(makeFakeBackupFtp()));
    const res = await POST(
      new NextRequest("http://localhost/api/platform/backups/test-ftp", { method: "POST" }),
      ctx,
    );
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
  });
});
