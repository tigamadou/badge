import { describe, it, expect } from "vitest";
import { PrismaClient } from "@prisma/client";
import { checkHealth } from "@/lib/health";
import { prisma } from "@/lib/prisma";

describe("checkHealth", () => {
  it("base joignable : 200 et status ok", async () => {
    expect(await checkHealth(prisma)).toEqual({ httpStatus: 200, body: { status: "ok" } });
  });

  it("base injoignable : 503 et status error, sans rien d'autre", async () => {
    // Vrai client Prisma vers un port ferme : aucun mock de la base.
    const unreachable = new PrismaClient({ datasourceUrl: "mysql://root:x@127.0.0.1:1/badge_test" });
    try {
      expect(await checkHealth(unreachable)).toEqual({ httpStatus: 503, body: { status: "error" } });
    } finally {
      await unreachable.$disconnect();
    }
  });
});
