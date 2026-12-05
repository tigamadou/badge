import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { makeStaff, makeUser } from "@/test/factories";
import { makeBackup, makeBackupSettings } from "@/test/factories-backups";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/backups/backups", async (orig) => {
  const actual = await orig<typeof import("@/lib/backups/backups")>();
  return { ...actual, requestBackup: vi.fn(actual.requestBackup) };
});
import { getServerSession } from "next-auth";
import * as backupsLib from "@/lib/backups/backups";
import { POST } from "../route";

const ctx = { params: Promise.resolve({}) };
const post = () => POST(new NextRequest("http://localhost/api/platform/backups", { method: "POST" }), ctx);

async function as(role: "SUPER_ADMIN" | "STAFF_ADMIN") {
  const u = await makeStaff(role);
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id, email: u.email, isStaff: true } } as never);
  return u;
}
const audits = () => prisma.activityLog.findMany({ where: { type: "BACKUP_REQUESTED" } });

beforeEach(async () => {
  vi.mocked(getServerSession).mockReset();
  await prisma.activityLog.deleteMany({ where: { type: "BACKUP_REQUESTED" } });
  await prisma.backup.deleteMany();
  await prisma.backupSettings.deleteMany();
});

describe("POST /api/platform/backups", () => {
  it("401 sans session, 403 non staff et STAFF_ADMIN", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null as never);
    expect((await post()).status).toBe(401);
    const plain = await makeUser();
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: plain.id } } as never);
    expect((await post()).status).toBe(403);
    await as("STAFF_ADMIN");
    expect((await post()).status).toBe(403);
  });

  it("201 : ligne PENDING / MANUAL, une seule ligne d'audit", async () => {
    const user = await as("SUPER_ADMIN");
    await makeBackupSettings();
    const res = await post();
    expect(res.status).toBe(201);
    const { backup } = await res.json();
    expect(backup).toMatchObject({ trigger: "MANUAL", status: "PENDING", sizeBytes: null, error: null });
    expect(Object.keys(backup)).not.toContain("lockedBy");
    const row = await prisma.backup.findUniqueOrThrow({ where: { id: backup.id } });
    expect(row.createdById).toBe(user.id);
    const logs = await audits();
    expect(logs).toHaveLength(1);
    expect(logs[0].targetId).toBe(backup.id);
  });

  it("409 si une sauvegarde est en attente ou en cours, sans ligne ni audit", async () => {
    await as("SUPER_ADMIN");
    await makeBackupSettings();
    await makeBackup({ status: "PENDING" });
    let res = await post();
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "BACKUP_IN_PROGRESS" });
    await prisma.backup.deleteMany();
    await makeBackup({ status: "RUNNING" });
    res = await post();
    expect(res.status).toBe(409);
    expect(await prisma.backup.count()).toBe(1);
    expect(await audits()).toHaveLength(0);
  });

  it("201 quand seules des sauvegardes DONE / FAILED existent", async () => {
    await as("SUPER_ADMIN");
    await makeBackupSettings();
    await makeBackup({ status: "DONE" });
    await makeBackup({ status: "FAILED", fileName: null, sizeBytes: null });
    expect((await post()).status).toBe(201);
  });

  it("422 sans reglages FTP ou hote vide, sans ligne ni audit", async () => {
    await as("SUPER_ADMIN");
    const res = await post();
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ error: "FTP_NOT_CONFIGURED" });
    await makeBackupSettings({ ftpHost: "" });
    expect((await post()).status).toBe(422);
    expect(await prisma.backup.count()).toBe(0);
    expect(await audits()).toHaveLength(0);
  });

  it("deux POST simultanes : un 201 et un 409", async () => {
    await as("SUPER_ADMIN");
    await makeBackupSettings();
    const statuses = (await Promise.all([post(), post()])).map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(await prisma.backup.count()).toBe(1);
  });

  it("laisse remonter une erreur inattendue", async () => {
    await as("SUPER_ADMIN");
    vi.mocked(backupsLib.requestBackup).mockRejectedValueOnce(new Error("boom"));
    await expect(post()).rejects.toThrow("boom");
  });
});
