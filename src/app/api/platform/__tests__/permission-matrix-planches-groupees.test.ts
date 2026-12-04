// Matrice de permissions de la route de lot des planches. Fichier autonome : le moteur partagé de la
// matrice (lot socle) peut ne pas être disponible, et importer permission-matrix.test.ts exécuterait
// sa suite. Il pourra être ramené à `runMatrix(rows)` plus tard, sans que ce soit nécessaire au lot.
import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { makeStaff, makeUser } from "@/test/factories";
import { isPermission, systemRolePermissions, type Permission } from "@/lib/permissions";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { getServerSession } from "next-auth";
import { POST } from "@/app/api/platform/print/sheets/batch/route";

type StaffKey = "SUPER_ADMIN" | "STAFF_ADMIN" | "STAFF_SUPPORT" | "STAFF_PRINTER" | "STAFF_OBSERVER";
const ALL: StaffKey[] = ["SUPER_ADMIN", "STAFF_ADMIN", "STAFF_SUPPORT", "STAFF_PRINTER", "STAFF_OBSERVER"];
const PRINT_WORK: StaffKey[] = ["SUPER_ADMIN", "STAFF_ADMIN", "STAFF_PRINTER"];

const ROWS: { route: string; method: "POST"; permission: Permission; allowed: StaffKey[]; body: unknown }[] = [
  {
    route: "/api/platform/print/sheets/batch",
    method: "POST",
    permission: "print.sheets.generate",
    allowed: PRINT_WORK,
    body: {},
  },
];

const session = (id: string) => vi.mocked(getServerSession).mockResolvedValue({ user: { id, isStaff: true } } as never);

describe("matrice de permissions : génération groupée des planches", () => {
  beforeEach(() => vi.mocked(getServerSession).mockReset());

  it("la permission est au catalogue et portée par les rôles attendus", () => {
    for (const row of ROWS) {
      expect(isPermission(row.permission)).toBe(true);
      for (const key of ALL) {
        expect(systemRolePermissions(key).has(row.permission), `${row.permission} pour ${key}`).toBe(row.allowed.includes(key));
      }
    }
  });

  it.each(ROWS.map((r) => [`${r.method} ${r.route}`, r] as const))("%s", async (_label, row) => {
    const call = () =>
      POST(
        new NextRequest(`http://localhost${row.route}`, {
          method: row.method,
          body: JSON.stringify(row.body),
          headers: { "content-type": "application/json" },
        }),
        { params: Promise.resolve({}) },
      );

    vi.mocked(getServerSession).mockResolvedValue(null as never);
    expect((await call()).status, "sans session").toBe(401);

    session((await makeUser()).id);
    expect((await call()).status, "non staff").toBe(403);

    for (const key of ALL) {
      session((await makeStaff(key)).id);
      const status = (await call()).status;
      if (row.allowed.includes(key)) expect([401, 403], `${key} doit passer la garde`).not.toContain(status);
      else expect(status, `${key} doit être refusé`).toBe(403);
    }
  });
});
