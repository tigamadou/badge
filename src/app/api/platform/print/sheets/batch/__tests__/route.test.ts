import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { makeEvent, makeOrg, makePrintLayout, makeStaff, seedFactories } from "@/test/factories";
import { makeOrderWithItems } from "@/test/factories-planches-groupees";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/badge-templates/render-badge", () => ({
  resolveEventTemplate: vi.fn(async () => ({ meta: { pages: 1, pageSize: { width: "324px", height: "204px" } } })),
}));
import { getServerSession } from "next-auth";
import { POST } from "@/app/api/platform/print/sheets/batch/route";

async function asStaff(role: "STAFF_PRINTER" | "STAFF_SUPPORT" | "STAFF_OBSERVER" = "STAFF_PRINTER") {
  const u = await makeStaff(role);
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id, email: u.email, name: u.name, isStaff: true } } as never);
  return u;
}

const call = (body?: unknown, raw?: string) =>
  POST(
    new NextRequest("http://localhost/api/platform/print/sheets/batch", {
      method: "POST",
      body: raw ?? JSON.stringify(body),
      headers: { "content-type": "application/json" },
    }),
    { params: Promise.resolve({}) },
  );

let orgId: string;
let eventId: string;
let layoutId: string;

beforeEach(async () => {
  seedFactories(41);
  vi.mocked(getServerSession).mockReset();
  orgId = (await makeOrg()).id;
  eventId = (await makeEvent(orgId)).id;
  layoutId = (await makePrintLayout()).id;
});

describe("POST /api/platform/print/sheets/batch", () => {
  it("400 sur un corps invalide", async () => {
    await asStaff();
    expect((await call(undefined, "pas du json")).status).toBe(400);
    expect((await call({ layoutId, selection: { mode: "IDS", requestIds: [] } })).status).toBe(400);
    const tooMany = Array.from({ length: 501 }, (_, i) => `id${i}`);
    expect((await call({ layoutId, selection: { mode: "IDS", requestIds: tooMany } })).status).toBe(400);
    const res = await call({ layoutId, selection: { mode: "AUTRE" } });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("VALIDATION");
  });

  it("404 sur un gabarit inconnu", async () => {
    await asStaff();
    const res = await call({ layoutId: "inconnu", selection: { mode: "ALL_PENDING" } });
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("LAYOUT_NOT_FOUND");
  });

  it("met en file les commandes cochées au nom de l'utilisateur", async () => {
    const user = await asStaff();
    const a = await makeOrderWithItems(eventId, orgId, "PAID", 1);
    const b = await makeOrderWithItems(eventId, orgId, "PAID", 2);
    const res = await call({ layoutId, selection: { mode: "IDS", requestIds: [a.id, b.id] } });
    expect(res.status).toBe(200);
    const report = await res.json();
    expect(report.queued).toBe(2);
    const generations = await prisma.printSheetGeneration.findMany({ where: { printRequestId: { in: [a.id, b.id] } } });
    expect(generations).toHaveLength(2);
    expect(generations.every((g) => g.status === "PENDING" && g.createdById === user.id)).toBe(true);
    const text = JSON.stringify(report);
    expect(text).not.toContain("registrationIds");
    expect(text).not.toContain("layoutSnapshot");
  });

  it("renvoie un bilan mixte en 200", async () => {
    await asStaff();
    const ok = await makeOrderWithItems(eventId, orgId, "PAID", 1);
    const onsite = await makeOrderWithItems(eventId, orgId, "PAID", 1, { type: "ONSITE" });
    const res = await call({ layoutId, selection: { mode: "IDS", requestIds: [ok.id, onsite.id, "inconnu"] } });
    expect(res.status).toBe(200);
    const report = await res.json();
    expect(report.queued).toBe(1);
    expect(report.skipped).toBe(2);
    expect(report.results.map((r: { reason?: string }) => r.reason)).toEqual([
      undefined,
      "PRINT_REQUEST_NOT_ADVANCE",
      "PRINT_REQUEST_NOT_FOUND",
    ]);
  });

  it("ALL_PENDING traite la file, vide ou non", async () => {
    await asStaff();
    const empty = await call({ layoutId, selection: { mode: "ALL_PENDING" } });
    expect(await empty.json()).toEqual({ queued: 0, skipped: 0, results: [] });
    const order = await makeOrderWithItems(eventId, orgId, "PAID", 1);
    const res = await call({ layoutId, selection: { mode: "ALL_PENDING" } });
    expect((await res.json()).queued).toBe(1);
    expect(await prisma.printSheetGeneration.count({ where: { printRequestId: order.id } })).toBe(1);
  });

  it.each(["STAFF_OBSERVER", "STAFF_SUPPORT"] as const)("403 pour %s, sans génération", async (role) => {
    await asStaff(role);
    const order = await makeOrderWithItems(eventId, orgId, "PAID", 1);
    const res = await call({ layoutId, selection: { mode: "IDS", requestIds: [order.id] } });
    expect(res.status).toBe(403);
    expect(await prisma.printSheetGeneration.count({ where: { printRequestId: order.id } })).toBe(0);
  });

  it("relance une erreur inattendue", async () => {
    vi.resetModules();
    vi.doMock("@/lib/print-sheets/batch", async (orig) => ({
      ...(await orig<typeof import("@/lib/print-sheets/batch")>()),
      createBatchGenerations: vi.fn().mockRejectedValue(new Error("boom")),
    }));
    await asStaff();
    const { POST: fresh } = await import("@/app/api/platform/print/sheets/batch/route");
    await expect(
      fresh(
        new NextRequest("http://localhost/api/platform/print/sheets/batch", {
          method: "POST",
          body: JSON.stringify({ layoutId, selection: { mode: "ALL_PENDING" } }),
          headers: { "content-type": "application/json" },
        }),
        { params: Promise.resolve({}) },
      ),
    ).rejects.toThrow("boom");
    vi.doUnmock("@/lib/print-sheets/batch");
    vi.resetModules();
  });
});
