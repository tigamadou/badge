// Moteur partagé de la matrice de permissions de l'espace plateforme.
// Usage : un fichier `permission-matrix-<lot>.test.ts` par lot (une ligne = un handler) :
//   import { GROUPS, runMatrix, type Row } from "./permission-matrix.shared";
//   const ROWS: Row[] = [...];
//   runMatrix(ROWS);
// Le module porte les délais de test. ATTENTION : il ne mocke pas next-auth ; chaque `permission-matrix-<lot>.test.ts` doit répéter
//   vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
// en tête de fichier (un vi.mock du module partagé n'est pas appliqué aux handlers importés par le test).
import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { makeStaff, makeUser } from "@/test/factories";
import { isPermission, systemRolePermissions, type Permission } from "@/lib/permissions";

// La matrice enchaîne des centaines de requêtes sur la vraie base : marge pour les machines chargées.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
import { getServerSession } from "next-auth";

export type StaffKey = "SUPER_ADMIN" | "STAFF_ADMIN" | "STAFF_SUPPORT" | "STAFF_PRINTER" | "STAFF_OBSERVER";
const ALL: StaffKey[] = ["SUPER_ADMIN", "STAFF_ADMIN", "STAFF_SUPPORT", "STAFF_PRINTER", "STAFF_OBSERVER"];
const SA: StaffKey[] = ["SUPER_ADMIN"];
const SA_AD: StaffKey[] = ["SUPER_ADMIN", "STAFF_ADMIN"];
const READ: StaffKey[] = ["SUPER_ADMIN", "STAFF_ADMIN", "STAFF_SUPPORT", "STAFF_OBSERVER"];
const VALIDATE: StaffKey[] = ["SUPER_ADMIN", "STAFF_ADMIN", "STAFF_SUPPORT"];
const PRINT_READ: StaffKey[] = ["SUPER_ADMIN", "STAFF_ADMIN", "STAFF_PRINTER", "STAFF_OBSERVER"];
const PRINT_WORK: StaffKey[] = ["SUPER_ADMIN", "STAFF_ADMIN", "STAFF_PRINTER"];
export const GROUPS = { ALL, SA, SA_AD, READ, VALIDATE, PRINT_READ, PRINT_WORK };

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
export type Row = {
  route: string;
  method: Method;
  load: () => Promise<Partial<Record<Method, Handler>>>;
  params?: Record<string, string>;
  /** Corps JSON de la requête (défaut : objet vide). */
  body?: unknown;
  /** Chaîne de requête (ex. "?context=print-product"). */
  query?: string;
  /** Permission attendue du catalogue (épinglée contre les rôles système). */
  permission: Permission;
  allowed: StaffKey[];
};

function request(row: Row) {
  const init: { method: Method; body?: string; headers?: Record<string, string> } = { method: row.method };
  if (row.method !== "GET") {
    init.body = JSON.stringify(row.body ?? {});
    init.headers = { "content-type": "application/json" };
  }
  return new NextRequest(`http://localhost${row.route}${row.query ?? ""}`, init);
}

function session(id: string) {
  vi.mocked(getServerSession).mockResolvedValue({ user: { id, isStaff: true } } as never);
}

export function runMatrix(ROWS: Row[]): void {
  describe("matrice de permissions de l'espace plateforme", () => {
    beforeEach(() => {
      vi.mocked(getServerSession).mockReset();
    });

    it("chaque ligne désigne une clé du catalogue et les rôles système la portent comme la spec", () => {
      for (const row of ROWS) {
        expect(isPermission(row.permission), `${row.method} ${row.route}`).toBe(true);
        for (const key of ALL) {
          expect(
            systemRolePermissions(key).has(row.permission),
            `${row.method} ${row.route} (${row.permission}) pour ${key}`,
          ).toBe(row.allowed.includes(key));
        }
      }
    });

    it.each(ROWS.map((r) => [`${r.method} ${r.route}`, r] as const))("%s", async (_label, row) => {
      const handler = (await row.load())[row.method];
      expect(handler, "handler exporté").toBeTypeOf("function");
      const call = () => handler!(request(row), { params: Promise.resolve(row.params ?? {}) });

      vi.mocked(getServerSession).mockResolvedValue(null as never);
      expect((await call()).status, "sans session").toBe(401);

      const plain = await makeUser();
      session(plain.id);
      expect((await call()).status, "non staff").toBe(403);

      for (const key of ALL) {
        const staff = await makeStaff(key);
        session(staff.id);
        const status = (await call()).status;
        if (row.allowed.includes(key)) {
          expect([401, 403], `${key} doit passer la garde (reçu ${status})`).not.toContain(status);
        } else {
          expect(status, `${key} doit être refusé`).toBe(403);
        }
      }
    });
  });
}
