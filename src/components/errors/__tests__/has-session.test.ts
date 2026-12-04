import { describe, expect, it, vi } from "vitest";
import { hasSession } from "../has-session";

const resp = (body: unknown, ok = true) =>
  ({ ok, json: async () => body }) as unknown as Response;

describe("hasSession", () => {
  it("true avec une session, et appelle /api/auth/session sans cache", async () => {
    const f = vi.fn().mockResolvedValue(resp({ user: { id: "u" } }));
    expect(await hasSession(f as unknown as typeof fetch)).toBe(true);
    expect(f).toHaveBeenCalledWith("/api/auth/session", expect.objectContaining({ cache: "no-store" }));
  });

  it("false sans session", async () => {
    expect(await hasSession(vi.fn().mockResolvedValue(resp({})) as unknown as typeof fetch)).toBe(false);
  });

  it("false sur statut d'erreur", async () => {
    expect(await hasSession(vi.fn().mockResolvedValue(resp({ user: {} }, false)) as unknown as typeof fetch)).toBe(false);
  });

  it("false sur rejet reseau", async () => {
    expect(await hasSession(vi.fn().mockRejectedValue(new Error("x")) as unknown as typeof fetch)).toBe(false);
  });

  it("false sur JSON invalide", async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, json: async () => { throw new Error("bad"); } });
    expect(await hasSession(f as unknown as typeof fetch)).toBe(false);
  });

  it("false sur reponse null", async () => {
    expect(await hasSession(vi.fn().mockResolvedValue(resp(null)) as unknown as typeof fetch)).toBe(false);
  });
});
