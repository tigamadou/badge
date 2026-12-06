import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import * as lib from "@/lib/maintenance-mode";
import { GET } from "@/app/api/internal/maintenance/route";

describe("GET /api/internal/maintenance", () => {
  beforeEach(async () => {
    await prisma.platformSettings.deleteMany({ where: { id: "singleton" } });
  });
  afterEach(() => vi.restoreAllMocks());

  it("ligne absente : ouvert, no-store, sans session", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ enabled: false, message: null });
  });

  it("actif avec message, sans autre champ", async () => {
    await prisma.platformSettings.create({
      data: { id: "singleton", maintenanceEnabled: true, maintenanceMessage: "Retour bientôt", smtpPassword: "secret" },
    });
    const body = await (await GET()).json();
    expect(body).toEqual({ enabled: true, message: "Retour bientôt" });
  });

  it("panne de lecture : 500 UNAVAILABLE", async () => {
    vi.spyOn(lib, "readMaintenanceState").mockRejectedValue(new Error("db"));
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "UNAVAILABLE" });
  });
});
