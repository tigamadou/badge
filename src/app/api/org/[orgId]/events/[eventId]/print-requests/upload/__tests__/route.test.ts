import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { sampleBytes } from "@/test/upload-bytes";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/storage", async (orig) => ({
  ...(await orig<typeof import("@/lib/storage")>()),
  uploadFile: vi.fn(async () => undefined),
}));
// Les gardes d'abonnement sont couverts ailleurs : l'organisation est considérée active.
vi.mock("@/lib/subscription-access", async () => {
  const { DEFAULT_RIGHTS } = await import("@/lib/subscription-rights");
  return {
    loadOrgAccess: vi.fn(async () => ({
      active: true,
      maxEvents: null,
      maxParticipantsPerEvent: null,
      rights: DEFAULT_RIGHTS,
    })),
  };
});
import { getServerSession } from "next-auth";
import { uploadFile } from "@/lib/storage";
import { POST } from "@/app/api/org/[orgId]/events/[eventId]/print-requests/upload/route";

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

async function seed() {
  const s = stamp();
  const user = await prisma.user.create({ data: { email: `pum-${s}@x.test`, password: "x", name: "U" } });
  const org = await prisma.organization.create({ data: { name: "O", slug: `o-${s}` } });
  const event = await prisma.event.create({
    data: { orgId: org.id, title: "E", slug: `e-${s}`, location: "L", date: new Date("2026-10-01") },
  });
  await prisma.eventMembership.create({ data: { userId: user.id, eventId: event.id, role: "ADMIN" } });
  vi.mocked(getServerSession).mockResolvedValue({
    user: { id: user.id, email: user.email, name: user.name, isStaff: false },
  } as never);
  return { org, event };
}

type F = { name: string; type: string; bytes: Buffer };
async function send(file: F) {
  const { org, event } = await seed();
  const fd = new FormData();
  const ab = new ArrayBuffer(file.bytes.byteLength);
  new Uint8Array(ab).set(file.bytes);
  fd.append("file", new Blob([ab], { type: file.type }), file.name);
  const req = new NextRequest(`http://localhost/api/org/${org.id}/events/${event.id}/print-requests/upload`, {
    method: "POST",
    body: fd,
  });
  return POST(req, { params: Promise.resolve({ orgId: org.id, eventId: event.id }) });
}

describe("POST …/print-requests/upload : type détecté par octets de tête", () => {
  beforeEach(() => {
    vi.mocked(getServerSession).mockReset();
    vi.mocked(uploadFile).mockClear();
  });

  it("accepte un vrai PDF et stocke avec le type détecté", async () => {
    const res = await send({ name: "m.pdf", type: "application/pdf", bytes: sampleBytes("application/pdf") });
    expect(res.status).toBe(200);
    expect((await res.json()).storageKey).toMatch(/\.pdf$/);
    expect(vi.mocked(uploadFile).mock.calls[0][2]).toBe("application/pdf");
  });

  it("accepte une image (kind document)", async () => {
    const res = await send({ name: "m.png", type: "image/png", bytes: sampleBytes("image/png") });
    expect(res.status).toBe(200);
    expect((await res.json()).storageKey).toMatch(/\.png$/);
  });

  it("refuse du HTML annoncé image/png, sans rien stocker", async () => {
    const res = await send({ name: "m.png", type: "image/png", bytes: Buffer.from("<html><script>1</script></html>") });
    expect(res.status).toBe(415);
    expect((await res.json()).code).toBe("BAD_TYPE");
    expect(uploadFile).not.toHaveBeenCalled();
  });

  it("refuse un type annoncé différent du type réel", async () => {
    const res = await send({ name: "m.jpg", type: "image/jpeg", bytes: sampleBytes("application/pdf") });
    expect(res.status).toBe(415);
    expect(uploadFile).not.toHaveBeenCalled();
  });

  it("refuse des octets vides", async () => {
    const res = await send({ name: "m.pdf", type: "application/pdf", bytes: Buffer.alloc(0) });
    expect(res.status).toBe(415);
  });

  it("refuse un fichier trop gros sans le lire", async () => {
    const spy = vi.spyOn(File.prototype, "arrayBuffer");
    try {
      const res = await send({ name: "g.pdf", type: "application/pdf", bytes: Buffer.alloc(5 * 1024 * 1024 + 1) });
      expect(res.status).toBe(413);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
