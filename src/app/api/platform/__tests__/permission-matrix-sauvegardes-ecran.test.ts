import { vi } from "vitest";
import { GROUPS, runMatrix, type Row } from "./permission-matrix.shared";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));

const ROWS: Row[] = [
  {
    route: "/api/platform/backups",
    method: "GET",
    load: () => import("@/app/api/platform/backups/route"),
    permission: "backups.read",
    allowed: GROUPS.SA,
  },
  {
    // Sans reglages FTP en base de test : 422, la garde est franchie.
    route: "/api/platform/backups",
    method: "POST",
    load: () => import("@/app/api/platform/backups/route"),
    permission: "backups.manage",
    allowed: GROUPS.SA,
  },
  {
    // Id inconnu : 404 pour le SUPER_ADMIN, la garde est franchie.
    route: "/api/platform/backups/inexistant/download",
    method: "GET",
    load: () => import("@/app/api/platform/backups/[backupId]/download/route") as never,
    params: { backupId: "inexistant" },
    permission: "backups.manage",
    allowed: GROUPS.SA,
  },
  {
    route: "/api/platform/backups/inexistant",
    method: "DELETE",
    load: () => import("@/app/api/platform/backups/[backupId]/route") as never,
    params: { backupId: "inexistant" },
    permission: "backups.manage",
    allowed: GROUPS.SA,
  },
];

runMatrix(ROWS);
