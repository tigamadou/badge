import { vi } from "vitest";
import { GROUPS, runMatrix, type Row } from "./permission-matrix.shared";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));

const ROWS: Row[] = [
  {
    route: "/api/platform/settings/maintenance",
    method: "PATCH",
    load: () => import("@/app/api/platform/settings/maintenance/route") as never,
    body: { enabled: false, message: null },
    permission: "settings.maintenance.update",
    allowed: GROUPS.SA,
  },
];

runMatrix(ROWS);
