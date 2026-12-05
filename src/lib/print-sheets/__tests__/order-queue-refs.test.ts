import { beforeEach, describe, expect, it, vi } from "vitest";
import { listOrderRefsToGenerate, listOrdersToGenerate } from "@/lib/print-sheets/order-queue";
import { makeEvent, makeOrg, makePrintGeneration, makePrintOrder, seedFactories } from "@/test/factories";

vi.mock("@/lib/badge-templates/render-badge", () => ({
  resolveEventTemplate: vi.fn(async () => ({ meta: { pages: 1 } })),
}));

let eventId: string;
let orgId: string;

beforeEach(async () => {
  seedFactories(21);
  const org = await makeOrg();
  const event = await makeEvent(org.id);
  orgId = org.id;
  eventId = event.id;
});

describe("listOrderRefsToGenerate", () => {
  it("renvoie les commandes à traiter, sans les autres", async () => {
    const none = await makePrintOrder({ eventId, orgId, status: "PAID" });
    const failed = await makePrintOrder({ eventId, orgId, status: "PAID" });
    const pending = await makePrintOrder({ eventId, orgId, status: "IN_PRODUCTION" });
    const running = await makePrintOrder({ eventId, orgId, status: "PAID" });
    const done = await makePrintOrder({ eventId, orgId, status: "PAID" });
    const submitted = await makePrintOrder({ eventId, orgId, status: "SUBMITTED" });
    const onsite = await makePrintOrder({ eventId, orgId, status: "PAID", type: "ONSITE" });
    await makePrintGeneration({ eventId, printRequestId: failed.id, data: { status: "FAILED" } });
    await makePrintGeneration({ eventId, printRequestId: pending.id, data: { status: "PENDING" } });
    await makePrintGeneration({ eventId, printRequestId: running.id, data: { status: "RUNNING" } });
    await makePrintGeneration({ eventId, printRequestId: done.id, data: { status: "DONE" } });

    const refs = await listOrderRefsToGenerate();
    const ids = refs.map((r) => r.id);
    expect(ids.sort()).toEqual([none.id, failed.id, pending.id, running.id].sort());
    expect(ids).not.toContain(done.id);
    expect(ids).not.toContain(submitted.id);
    expect(ids).not.toContain(onsite.id);
    expect(refs.find((r) => r.id === none.id)).toEqual({ id: none.id, reference: none.reference, eventId });
  });

  it("garde l'ordre et les identifiants de listOrdersToGenerate", async () => {
    for (let i = 0; i < 3; i++) {
      await makePrintOrder({ eventId, orgId, status: "PAID", data: { paidAt: new Date(2026, 0, 3 - i) } });
    }
    const refs = await listOrderRefsToGenerate();
    const rows = await listOrdersToGenerate();
    expect(refs.map((r) => r.id)).toEqual(rows.map((r) => r.requestId));
  });

  it("renvoie une liste vide quand la file est vide", async () => {
    expect(await listOrderRefsToGenerate()).toEqual([]);
  });
});
