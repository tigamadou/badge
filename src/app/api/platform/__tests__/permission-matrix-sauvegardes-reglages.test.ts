import { vi } from "vitest";
import { GROUPS, runMatrix, type Row } from "./permission-matrix.shared";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));

const ROWS: Row[] = [
  {
    route: "/api/platform/backups/settings",
    method: "GET",
    load: () => import("@/app/api/platform/backups/settings/route"),
    permission: "backups.read",
    allowed: GROUPS.SA,
  },
  {
    route: "/api/platform/backups/settings",
    method: "PATCH",
    load: () => import("@/app/api/platform/backups/settings/route"),
    body: { retention: 7 },
    permission: "backups.manage",
    allowed: GROUPS.SA,
  },
  {
    // Sans reglages FTP la route repond 409 avant toute connexion : la permission est bien passee.
    route: "/api/platform/backups/test-ftp",
    method: "POST",
    load: () => import("@/app/api/platform/backups/test-ftp/route"),
    permission: "backups.manage",
    allowed: GROUPS.SA,
  },
];

runMatrix(ROWS);
