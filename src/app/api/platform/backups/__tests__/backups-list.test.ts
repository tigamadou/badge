import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { makeStaff, makeUser } from "@/test/factories";
import { makeBackup, makeBackupSettings } from "@/test/factories-backups";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { getServerSession } from "next-auth";
import { GET } from "../route";

const ctx = { params: Promise.resolve({}) };
const get = (qs = "") => GET(new NextRequest(`http://localhost/api/platform/backups${qs}`), ctx);

async function as(role: "SUPER_ADMIN" | "STAFF_ADMIN") {
  const u = await makeStaff(role);
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id, email: u.email, isStaff: true } } as never);
}

beforeEach(async () => {
  vi.mocked(getServerSession).mockReset();
  await prisma.backup.deleteMany();
  await prisma.backupSettings.deleteMany();
});

describe("GET /api/platform/backups", () => {
  it("401 sans session, 403 non staff et STAFF_ADMIN", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null as never);
    expect((await get()).status).toBe(401);
    const plain = await makeUser();
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: plain.id } } as never);
    expect((await get()).status).toBe(403);
    await as("STAFF_ADMIN");
    expect((await get()).status).toBe(403);
  });

  it("200 SUPER_ADMIN : forme exacte, sans champ interne ni reglage FTP", async () => {
    await as("SUPER_ADMIN");
    await makeBackupSettings({ ftpPassword: "Pw-Liste-Unique-7" });
    await makeBackup({ lockedBy: "w", attempts: 1 });
    const res = await get();
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toMatch(/lockedBy|heartbeatAt|attempts|createdById|ftp/i);
    expect(text).not.toContain("Pw-Liste-Unique-7");
    const body = JSON.parse(text);
    expect(Object.keys(body).sort()).toEqual(["backups", "page", "pageSize", "total", "totalPages"]);
    expect(body.total).toBe(1);
  });

  it("respecte page et pageSize, ne cree pas les reglages", async () => {
    await as("SUPER_ADMIN");
    for (let i = 0; i < 12; i++) await makeBackup({ createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)) });
    const body = await (await get("?pageSize=10&page=2")).json();
    expect(body).toMatchObject({ page: 2, pageSize: 10, total: 12, totalPages: 2 });
    expect(body.backups).toHaveLength(2);
    expect(await prisma.backupSettings.count()).toBe(0);
  });
});
