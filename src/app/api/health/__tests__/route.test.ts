import { describe, it, expect } from "vitest";
import { GET } from "@/app/api/health/route";
import { config } from "@/middleware";

describe("GET /api/health", () => {
  it("repond 200 avec seulement le status, sans cache", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("n'est pas gardee par le middleware d'authentification", () => {
    const covered = config.matcher.some((m: string) => {
      const prefix = m.replace(/\/:path\*$/, "");
      return "/api/health" === prefix || "/api/health".startsWith(`${prefix}/`);
    });
    expect(covered).toBe(false);
  });
});
