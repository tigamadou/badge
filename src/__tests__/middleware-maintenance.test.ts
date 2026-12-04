import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";

const SECRET = "test-secret-middleware";
type Mw = typeof import("@/middleware").middleware;
let middleware: Mw;
let fetchMock: ReturnType<typeof vi.fn>;

const stateResponse = (enabled: boolean, message: string | null = "Retour à 18 h") =>
  new Response(JSON.stringify({ enabled, message }));

async function call(path: string, opts: { staff?: boolean } = {}) {
  const headers: Record<string, string> = {};
  if (opts.staff !== undefined) {
    const t = await encode({ token: { sub: "u1", id: "u1", email: "u@x.test", name: "U", isStaff: opts.staff }, secret: SECRET });
    headers.cookie = `next-auth.session-token=${t}`;
  }
  return middleware(new NextRequest(`http://localhost${path}`, { headers }));
}

async function setup(impl: () => Promise<Response> | Response) {
  fetchMock = vi.fn(async () => impl());
  vi.stubGlobal("fetch", fetchMock);
  vi.resetModules();
  process.env.NEXTAUTH_SECRET = SECRET;
  process.env.PORT = "3999";
  delete process.env.INTERNAL_APP_URL;
  ({ middleware } = await import("@/middleware"));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("maintenance inactive", () => {
  it("laisse passer pages et API publiques", async () => {
    await setup(() => stateResponse(false));
    expect((await call("/")).status).toBe(200);
    expect((await call("/api/public/events/x")).status).toBe(200);
  });
});

describe("maintenance active", () => {
  beforeEach(() => setup(() => stateResponse(true)));

  it("ferme les pages avec un 503 et Retry-After (réécriture vers /maintenance)", async () => {
    for (const p of ["/", "/verify/BADGE"]) {
      const res = await call(p);
      expect(res.status).toBe(503);
      expect(res.headers.get("retry-after")).toBe("120");
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("x-middleware-rewrite")).toContain("/maintenance");
    }
  });

  it("ferme les API en JSON", async () => {
    for (const p of ["/api/public/verify/BADGE", "/api/org/o1/x"]) {
      const res = await call(p);
      expect(res.status).toBe(503);
      expect(res.headers.get("retry-after")).toBe("120");
      expect(await res.json()).toEqual({ error: "MAINTENANCE" });
    }
  });

  it("ferme un utilisateur connecté non staff", async () => {
    expect((await call("/org/o1", { staff: false })).status).toBe(503);
    expect((await call("/api/org/o1/x", { staff: false })).status).toBe(503);
  });

  it("laisse passer le staff, avec le comportement existant", async () => {
    expect((await call("/", { staff: true })).status).toBe(200);
    expect((await call("/api/platform/x", { staff: true })).status).toBe(200);
    const res = await call("/platform", { staff: true });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-request-x-pathname")).toBe("/platform");
  });

  it("ne ferme pas les exceptions, sans consulter l'état", async () => {
    fetchMock.mockClear();
    for (const p of [
      "/login",
      "/api/auth/session",
      "/api/health",
      "/api/webhooks/fedapay",
      "/org/o1/subscription/return",
      "/event/e1/print/r1/return",
      "/logo.png",
      "/maintenance",
    ]) {
      const res = await call(p);
      // Pas fermées par la maintenance (une page protégée sans jeton garde sa redirection /login).
      expect(res.status, p).not.toBe(503);
      expect(res.headers.get("x-middleware-rewrite"), p).toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("interroge l'adresse locale du serveur", async () => {
    await call("/");
    expect(fetchMock.mock.calls[0][0]).toBe("http://127.0.0.1:3999/api/internal/maintenance");
  });
});

describe("panne de lecture : site ouvert", () => {
  it.each([
    ["exception", () => Promise.reject(new Error("down"))],
    ["HTTP 500", () => new Response("{}", { status: 500 })],
    ["JSON invalide", () => new Response("<html>")],
    ["forme inattendue", () => new Response(JSON.stringify({ enabled: "oui" }))],
    ["délai dépassé", () => Promise.reject(new DOMException("timeout", "TimeoutError"))],
  ])("%s", async (_n, impl) => {
    await setup(impl as never);
    expect((await call("/")).status).toBe(200);
    expect((await call("/api/public/x")).status).toBe(200);
  });
});

describe("cache de 10 s", () => {
  it("un seul appel dans la fenêtre, un second après 10 s", async () => {
    await setup(() => stateResponse(true));
    await call("/");
    await call("/");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_001);
    await call("/");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
