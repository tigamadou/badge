import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { GenerationError } from "@/lib/print-sheets/generations";
import { BATCH_MAX_REQUESTS, createBatchGenerations } from "@/lib/print-sheets/batch";
import { makeEvent, makeOrg, makePrintGeneration, makePrintLayout, makeStaff, seedFactories } from "@/test/factories";
import { makeOrderWithItems } from "@/test/factories-planches-groupees";

vi.mock("@/lib/badge-templates/render-badge", () => ({
  resolveEventTemplate: vi.fn(async () => ({ meta: { pages: 1, pageSize: { width: "324px", height: "204px" } } })),
}));

const failing = vi.hoisted(() => ({ noncompliant: "", boom: "" }));
vi.mock("@/lib/event-image-compliance", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/event-image-compliance")>();
  return {
    ...original,
    assertEventImagesCompliant: vi.fn(async (event: { id: string }) => {
      if (event.id === failing.noncompliant) {
        throw new original.EventImagesNoncompliantError([
          {
            slot: "logo",
            reason: "RATIO",
            message: "ratio",
            expected: { width: 1, height: 1 } as never,
            actual: { width: 2, height: 1 },
          },
        ]);
      }
      if (event.id === failing.boom) throw new Error("secret-technical-detail");
    }),
  };
});

let orgId: string;
let eventId: string;
let layoutId: string;
let userId: string;

beforeEach(async () => {
  seedFactories(31);
  failing.noncompliant = "";
  failing.boom = "";
  vi.spyOn(console, "error").mockImplementation(() => {});
  const org = await makeOrg();
  orgId = org.id;
  eventId = (await makeEvent(org.id)).id;
  layoutId = (await makePrintLayout()).id;
  userId = (await makeStaff("STAFF_PRINTER")).id;
});

const run = (requestIds: string[]) =>
  createBatchGenerations({ layoutId, selection: { mode: "IDS", requestIds }, userId });

describe("createBatchGenerations", () => {
  it("met en file trois commandes payées, dans l'ordre, doublons retirés", async () => {
    const a = await makeOrderWithItems(eventId, orgId, "PAID", 2);
    const b = await makeOrderWithItems(eventId, orgId, "IN_PRODUCTION", 1);
    const c = await makeOrderWithItems(eventId, orgId, "PAID", 1);
    const report = await run([b.id, a.id, b.id, c.id]);
    expect(report.queued).toBe(3);
    expect(report.skipped).toBe(0);
    expect(report.results.map((r) => r.requestId)).toEqual([b.id, a.id, c.id]);
    const generations = await prisma.printSheetGeneration.findMany({ where: { printRequestId: { in: [a.id, b.id, c.id] } } });
    expect(generations).toHaveLength(3);
    expect(generations.every((g) => g.status === "PENDING" && g.createdById === userId)).toBe(true);
    const logs = await prisma.activityLog.count({
      where: { type: "PRINT_SHEETS_GENERATED", targetId: { in: generations.map((g) => g.id) } },
    });
    expect(logs).toBe(3);
    const events = await prisma.printRequestMessage.count({
      where: { requestId: { in: [a.id, b.id, c.id] }, eventType: "SHEETS_GENERATED" },
    });
    expect(events).toBe(3);
  });

  it("produit un bilan mixte sans que les refus arrêtent les autres", async () => {
    const badEvent = await makeEvent(orgId);
    const boomEvent = await makeEvent(orgId);
    failing.noncompliant = badEvent.id;
    failing.boom = boomEvent.id;
    const running = await makeOrderWithItems(eventId, orgId, "PAID", 1);
    await makePrintGeneration({ eventId, printRequestId: running.id, data: { status: "RUNNING" } });
    const onsite = await makeOrderWithItems(eventId, orgId, "PAID", 1, { type: "ONSITE" });
    const submitted = await makeOrderWithItems(eventId, orgId, "SUBMITTED", 1);
    const empty = await makeOrderWithItems(eventId, orgId, "PAID", 0);
    const bad = await makeOrderWithItems(badEvent.id, orgId, "PAID", 1);
    const boom = await makeOrderWithItems(boomEvent.id, orgId, "PAID", 1);
    const valid = await makeOrderWithItems(eventId, orgId, "PAID", 1);

    const report = await run([running.id, onsite.id, submitted.id, "inconnu", empty.id, bad.id, boom.id, valid.id]);
    expect(report.queued).toBe(1);
    expect(report.skipped).toBe(7);
    const by = Object.fromEntries(report.results.map((r) => [r.requestId, r]));
    const reason = (id: string) => (by[id].status === "SKIPPED" ? by[id].reason : "QUEUED");
    expect(reason(running.id)).toBe("GENERATION_IN_PROGRESS");
    expect(reason(onsite.id)).toBe("PRINT_REQUEST_NOT_ADVANCE");
    expect(reason(submitted.id)).toBe("PRINT_REQUEST_NOT_PAID");
    expect(reason("inconnu")).toBe("PRINT_REQUEST_NOT_FOUND");
    expect(by["inconnu"].reference).toBeNull();
    expect(reason(empty.id)).toBe("EMPTY_SELECTION");
    expect(reason(bad.id)).toBe("EVENT_IMAGES_NONCOMPLIANT");
    expect(reason(boom.id)).toBe("INTERNAL_ERROR");
    expect(reason(valid.id)).toBe("QUEUED");
    expect(JSON.stringify(report)).not.toContain("secret-technical-detail");
  });

  it("remplace une planche DONE ou FAILED en gardant une seule ligne", async () => {
    const done = await makeOrderWithItems(eventId, orgId, "PAID", 1);
    const failed = await makeOrderWithItems(eventId, orgId, "PAID", 1);
    const g1 = await makePrintGeneration({ eventId, printRequestId: done.id, data: { status: "DONE" } });
    const g2 = await makePrintGeneration({ eventId, printRequestId: failed.id, data: { status: "FAILED" } });
    const report = await run([done.id, failed.id]);
    expect(report.queued).toBe(2);
    const after = await prisma.printSheetGeneration.findMany({ where: { printRequestId: { in: [done.id, failed.id] } } });
    expect(after.map((g) => g.id).sort()).toEqual([g1.id, g2.id].sort());
    expect(after.every((g) => g.status === "PENDING")).toBe(true);
  });

  it("ALL_PENDING lit la file « À traiter » sans plafond et écarte les planches en attente ou en cours", async () => {
    expect(BATCH_MAX_REQUESTS).toBe(500);
    const ids: string[] = [];
    for (let i = 0; i < 30; i++) {
      const o = await makeOrderWithItems(eventId, orgId, "PAID", 1, { paidAt: new Date(2026, 0, 1, 0, i) });
      ids.push(o.id);
    }
    const failed = await makeOrderWithItems(eventId, orgId, "PAID", 1, { paidAt: new Date(2026, 0, 2) });
    await makePrintGeneration({ eventId, printRequestId: failed.id, data: { status: "FAILED" } });
    const done = await makeOrderWithItems(eventId, orgId, "PAID", 1);
    await makePrintGeneration({ eventId, printRequestId: done.id, data: { status: "DONE" } });
    for (const status of ["PENDING", "RUNNING"] as const) {
      const busy = await makeOrderWithItems(eventId, orgId, "PAID", 1);
      await makePrintGeneration({ eventId, printRequestId: busy.id, data: { status } });
    }
    await makeOrderWithItems(eventId, orgId, "PAID", 1, { type: "ONSITE" });
    await makeOrderWithItems(eventId, orgId, "SUBMITTED", 1);

    const report = await createBatchGenerations({ layoutId, selection: { mode: "ALL_PENDING" }, userId });
    expect(report.queued).toBe(31);
    expect(report.skipped).toBe(0);
    expect(report.results.map((r) => r.requestId)).toEqual([...ids, failed.id]);
  });

  it("ALL_PENDING sur une file vide renvoie un bilan vide", async () => {
    expect(await createBatchGenerations({ layoutId, selection: { mode: "ALL_PENDING" }, userId })).toEqual({
      queued: 0,
      skipped: 0,
      results: [],
    });
  });

  it("refuse un gabarit inexistant ou archivé sans rien créer", async () => {
    const order = await makeOrderWithItems(eventId, orgId, "PAID", 1);
    const archived = await makePrintLayout({ archived: true });
    for (const id of ["inconnu", archived.id]) {
      const err = await createBatchGenerations({ layoutId: id, selection: { mode: "IDS", requestIds: [order.id] }, userId }).catch((e) => e);
      expect(err).toBeInstanceOf(GenerationError);
      expect(err.code).toBe("LAYOUT_NOT_FOUND");
    }
    expect(await prisma.printSheetGeneration.count({ where: { printRequestId: order.id } })).toBe(0);
  });
});
