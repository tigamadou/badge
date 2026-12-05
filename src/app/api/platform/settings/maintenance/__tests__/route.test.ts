import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { makeStaff } from "@/test/factories";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { getServerSession } from "next-auth";
import { PATCH } from "@/app/api/platform/settings/maintenance/route";

const call = (body: unknown) =>
  PATCH(
    new NextRequest("http://localhost/api/platform/settings/maintenance", {
      method: "PATCH",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "content-type": "application/json" },
    }),
    { params: Promise.resolve({}) },
  );

async function asSuperAdmin() {
  const u = await makeStaff("SUPER_ADMIN");
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id, isStaff: true } } as never);
  return u;
}

describe("PATCH /api/platform/settings/maintenance", () => {
  beforeEach(async () => {
    vi.mocked(getServerSession).mockReset();
    await prisma.platformSettings.deleteMany({ where: { id: "singleton" } });
  });

  it("401 sans session", async () => {
    expect((await call({ enabled: true, message: null })).status).toBe(401);
  });

  it("403 sans la permission", async () => {
    const u = await makeStaff("STAFF_ADMIN");
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id, isStaff: true } } as never);
    expect((await call({ enabled: true, message: null })).status).toBe(403);
  });

  it("active avec message (upsert), audit sans le texte", async () => {
    const u = await asSuperAdmin();
    const res = await call({ enabled: true, message: "  Retour à 18 h " });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ maintenance: { enabled: true, message: "Retour à 18 h" } });
    const log = await prisma.activityLog.findFirst({
      where: { type: "MAINTENANCE_UPDATED", userId: u.id },
      orderBy: { createdAt: "desc" },
    });
    expect(log).not.toBeNull();
    expect(JSON.stringify(log!.details)).not.toContain("18 h");
    expect(log!.details).toMatchObject({ enabled: true, hasMessage: true });
  });

  it("désactive et met à jour une ligne existante", async () => {
    await asSuperAdmin();
    await call({ enabled: true, message: "x" });
    const res = await call({ enabled: false, message: "   " });
    expect(await res.json()).toEqual({ maintenance: { enabled: false, message: null } });
    expect(await prisma.platformSettings.count({ where: { id: "singleton" } })).toBe(1);
  });

  it("refuse un message de 501 caractères", async () => {
    await asSuperAdmin();
    expect((await call({ enabled: true, message: "a".repeat(501) })).status).toBe(400);
    expect((await call({ enabled: true, message: "a".repeat(500) })).status).toBe(200);
  });

  it("refuse un corps invalide ou absent", async () => {
    await asSuperAdmin();
    for (const b of ["", "pas du json", { enabled: "oui", message: null }, {}]) {
      const res = await call(b);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "INVALID_BODY" });
    }
  });
});
