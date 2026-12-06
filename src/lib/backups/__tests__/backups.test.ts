import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prisma } from "@/lib/prisma";
import { makeUser, seedFactories } from "@/test/factories";
import {
  fakeBackupFtpFactory,
  makeBackupSettings,
  makeFakeBackupFtp,
} from "@/test/factories-backups";
import { overrideBackupFtp } from "../ftp";
import { BackupError, deleteBackup, requestBackup, requestScheduledBackup } from "../backups";
import { makeBackupRow } from "./helpers-execution";

seedFactories(7001);

beforeEach(async () => {
  await prisma.backup.deleteMany();
  await prisma.backupSettings.deleteMany();
});
afterEach(() => overrideBackupFtp(null));

const code = async (p: Promise<unknown>) => p.then(() => null, (e: BackupError) => e.code);

describe("requestBackup", () => {
  it("refuse sans reglages ou sans FTP configure", async () => {
    expect(await code(requestBackup({ trigger: "MANUAL" }))).toBe("FTP_NOT_CONFIGURED");
    await makeBackupSettings({ ftpHost: "" });
    expect(await code(requestBackup({ trigger: "MANUAL" }))).toBe("FTP_NOT_CONFIGURED");
  });

  it("refuse si une sauvegarde est PENDING puis RUNNING", async () => {
    await makeBackupSettings();
    const row = await makeBackupRow({ status: "PENDING" });
    expect(await code(requestBackup({ trigger: "MANUAL" }))).toBe("BACKUP_IN_PROGRESS");
    await prisma.backup.update({ where: { id: row.id }, data: { status: "RUNNING" } });
    expect(await code(requestBackup({ trigger: "MANUAL" }))).toBe("BACKUP_IN_PROGRESS");
  });

  it("cree une MANUAL avec utilisateur et journal", async () => {
    await makeBackupSettings();
    const user = await makeUser();
    const b = await requestBackup({ trigger: "MANUAL", userId: user.id });
    expect(b).toMatchObject({ status: "PENDING", trigger: "MANUAL", createdById: user.id, attempts: 0 });
    const log = await prisma.activityLog.findFirst({ where: { type: "BACKUP_REQUESTED", targetId: b.id } });
    expect(log?.userId).toBe(user.id);
    expect(log?.details).toEqual({ trigger: "MANUAL" });
  });

  it("deux appels concurrents : un seul reussit", async () => {
    await makeBackupSettings();
    const res = await Promise.allSettled([requestBackup({ trigger: "MANUAL" }), requestBackup({ trigger: "MANUAL" })]);
    expect(res.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.backup.count()).toBe(1);
  });

  it("sans utilisateur : createdById null", async () => {
    await makeBackupSettings();
    expect((await requestBackup({ trigger: "AUTO" })).createdById).toBeNull();
  });
});

describe("deleteBackup", () => {
  it("supprime le fichier distant puis la ligne", async () => {
    await makeBackupSettings();
    const ftp = makeFakeBackupFtp({ files: { "a.tar": "x" } });
    overrideBackupFtp(fakeBackupFtpFactory(ftp));
    const row = await makeBackupRow({ status: "DONE", fileName: "a.tar" });
    await deleteBackup(row.id);
    expect(ftp.files.has("a.tar")).toBe(false);
    expect(ftp.calls.close).toBe(1);
    expect(await prisma.backup.count()).toBe(0);
  });

  it("tolere un fichier deja absent", async () => {
    await makeBackupSettings();
    const ftp = makeFakeBackupFtp();
    overrideBackupFtp(fakeBackupFtpFactory(ftp));
    const row = await makeBackupRow({ status: "DONE", fileName: "gone.tar" });
    await deleteBackup(row.id);
    expect(ftp.calls.remove).toEqual([]);
    expect(await prisma.backup.count()).toBe(0);
  });

  it("une erreur FTP conserve la ligne et ferme la connexion", async () => {
    await makeBackupSettings();
    const ftp = makeFakeBackupFtp({ files: { "a.tar": "x" }, failOn: { remove: new Error("boom") } });
    overrideBackupFtp(fakeBackupFtpFactory(ftp));
    const row = await makeBackupRow({ status: "DONE", fileName: "a.tar" });
    await expect(deleteBackup(row.id)).rejects.toThrow("boom");
    expect(ftp.calls.close).toBe(1);
    expect(await prisma.backup.count()).toBe(1);
  });

  it("DONE sans FTP configure : refuse", async () => {
    const row = await makeBackupRow({ status: "DONE", fileName: "a.tar" });
    expect(await code(deleteBackup(row.id))).toBe("FTP_NOT_CONFIGURED");
    await makeBackupSettings({ ftpHost: "" });
    expect(await code(deleteBackup(row.id))).toBe("FTP_NOT_CONFIGURED");
  });

  it("ligne FAILED sans FTP : supprimee", async () => {
    const row = await makeBackupRow({ status: "FAILED" });
    await deleteBackup(row.id);
    expect(await prisma.backup.count()).toBe(0);
  });

  it("refuse PENDING, RUNNING et inconnue", async () => {
    const p = await makeBackupRow({ status: "PENDING" });
    const r = await makeBackupRow({ status: "RUNNING" });
    expect(await code(deleteBackup(p.id))).toBe("BACKUP_IN_PROGRESS");
    expect(await code(deleteBackup(r.id))).toBe("BACKUP_IN_PROGRESS");
    expect(await code(deleteBackup("nope"))).toBe("BACKUP_NOT_FOUND");
  });
});

describe("requestScheduledBackup", () => {
  // 03:00 heure du Benin = 02:00 UTC.
  const daily = { frequency: "DAILY" as const, hour: 3 };
  const before = new Date("2026-12-05T01:30:00Z");
  const after = new Date("2026-12-05T02:30:00Z");
  const reset = () => prisma.backup.deleteMany();

  it("null sans reglages, desactivee ou FTP absent", async () => {
    expect(await requestScheduledBackup(after)).toBeNull();
    await makeBackupSettings({ frequency: "DISABLED" });
    expect(await requestScheduledBackup(after)).toBeNull();
    await makeBackupSettings({ ...daily, ftpHost: "" });
    expect(await requestScheduledBackup(after)).toBeNull();
  });

  it("cree une AUTO apres l'echeance, une seule par periode", async () => {
    await makeBackupSettings(daily);
    const created = await requestScheduledBackup(after);
    expect(created).toMatchObject({ trigger: "AUTO", status: "PENDING" });
    expect(await requestScheduledBackup(after)).toBeNull();
    expect(await prisma.backup.count()).toBe(1);
    expect(await prisma.activityLog.count({ where: { type: "BACKUP_REQUESTED", targetId: created!.id } })).toBe(1);
  });

  it("une AUTO FAILED de la periode bloque la creation", async () => {
    await makeBackupSettings(daily);
    await makeBackupRow({ trigger: "AUTO", status: "FAILED", createdAt: new Date("2026-12-05T02:10:00Z") });
    expect(await requestScheduledBackup(after)).toBeNull();
  });

  it("une AUTO de la periode precedente n'empeche pas", async () => {
    await makeBackupSettings(daily);
    await makeBackupRow({ trigger: "AUTO", status: "DONE", createdAt: new Date("2026-12-04T02:10:00Z") });
    expect(await requestScheduledBackup(after)).not.toBeNull();
  });

  it("avant l'echeance du jour, la derniere echeance est celle de la veille", async () => {
    await makeBackupSettings(daily);
    await makeBackupRow({ trigger: "AUTO", status: "DONE", createdAt: new Date("2026-12-04T02:10:00Z") });
    expect(await requestScheduledBackup(before)).toBeNull();
  });

  it("une sauvegarde en cours : null", async () => {
    await makeBackupSettings(daily);
    await makeBackupRow({ trigger: "MANUAL", status: "RUNNING", createdAt: new Date("2026-12-01T00:00:00Z") });
    expect(await requestScheduledBackup(after)).toBeNull();
  });

  it("hebdomadaire et mensuelle", async () => {
    // 2026-12-05 est un samedi (6) ; echeance samedi 03:00.
    await makeBackupSettings({ frequency: "WEEKLY", weekday: 6, hour: 3 });
    expect(await requestScheduledBackup(after)).not.toBeNull();
    await reset();
    await makeBackupSettings({ frequency: "MONTHLY", dayOfMonth: 28, hour: 3 });
    expect(await requestScheduledBackup(new Date("2026-12-28T02:30:00Z"))).not.toBeNull();
  });

  it("arret de 3 jours : une seule creation", async () => {
    await makeBackupSettings(daily);
    const later = new Date("2026-12-08T02:30:00Z");
    expect(await requestScheduledBackup(later)).not.toBeNull();
    await prisma.backup.updateMany({ data: { status: "DONE", createdAt: new Date("2026-12-08T02:10:00Z") } });
    expect(await requestScheduledBackup(later)).toBeNull();
  });

  it("deux appels concurrents : une seule ligne", async () => {
    await makeBackupSettings(daily);
    await Promise.all([requestScheduledBackup(after), requestScheduledBackup(after)]);
    expect(await prisma.backup.count()).toBe(1);
  });
});
