// Comportement historique du middleware (hors maintenance) : écrit avant son extension.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";

const SECRET = "test-secret-middleware";
let middleware: typeof import("@/middleware").middleware;

async function jwt(isStaff: boolean) {
  return encode({ token: { sub: "u1", id: "u1", email: "u@x.test", name: "U", isStaff }, secret: SECRET });
}

async function call(path: string, token?: string) {
  const headers: Record<string, string> = {};
  if (token) headers.cookie = `next-auth.session-token=${token}`;
  return middleware(new NextRequest(`http://localhost${path}`, { headers }));
}

beforeAll(async () => {
  process.env.NEXTAUTH_SECRET = SECRET;
  ({ middleware } = await import("@/middleware"));
});
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ enabled: false, message: null }))));
});
afterEach(() => vi.unstubAllGlobals());

describe("middleware (comportement existant)", () => {
  it("page protégée sans jeton : redirection /login avec callbackUrl", async () => {
    const res = await call("/org/o1");
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/login");
    expect(loc.searchParams.get("callbackUrl")).toBe("/org/o1");
  });

  it("API protégée sans jeton : 401", async () => {
    const res = await call("/api/org/o1/x");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("jeton non staff : /platform redirige vers /, /api/platform répond 403", async () => {
    const t = await jwt(false);
    const page = await call("/platform", t);
    expect(new URL(page.headers.get("location")!).pathname).toBe("/");
    const api = await call("/api/platform/x", t);
    expect(api.status).toBe(403);
    expect(await api.json()).toEqual({ error: "Forbidden" });
  });

  it("jeton staff : passe avec x-pathname", async () => {
    const res = await call("/platform", await jwt(true));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-request-x-pathname")).toBe("/platform");
  });

  it("jeton non staff sur page org : passe", async () => {
    const res = await call("/org/o1", await jwt(false));
    expect(res.status).toBe(200);
  });

  it("page publique : passe sans x-pathname", async () => {
    const res = await call("/");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-request-x-pathname")).toBeNull();
  });
});
