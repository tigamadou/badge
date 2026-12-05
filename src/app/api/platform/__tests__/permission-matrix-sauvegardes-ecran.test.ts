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
];

runMatrix(ROWS);
