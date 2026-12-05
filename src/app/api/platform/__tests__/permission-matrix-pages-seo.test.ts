import { vi } from "vitest";
import { GROUPS, runMatrix, type Row } from "./permission-matrix.shared";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));

const KEY = { key: "about" };
const ROWS: Row[] = [
  { route: "/api/platform/pages", method: "GET", load: () => import("@/app/api/platform/pages/route") as never, permission: "site_pages.read", allowed: GROUPS.SA },
  { route: "/api/platform/pages/about", method: "GET", load: () => import("@/app/api/platform/pages/[key]/route") as never, params: KEY, permission: "site_pages.read", allowed: GROUPS.SA },
  { route: "/api/platform/pages/about", method: "PATCH", load: () => import("@/app/api/platform/pages/[key]/route") as never, params: KEY, permission: "site_pages.update", allowed: GROUPS.SA },
  { route: "/api/platform/pages/about", method: "DELETE", load: () => import("@/app/api/platform/pages/[key]/route") as never, params: KEY, permission: "site_pages.update", allowed: GROUPS.SA },
  { route: "/api/platform/pages/about/image", method: "POST", load: () => import("@/app/api/platform/pages/[key]/image/route") as never, params: KEY, permission: "site_pages.update", allowed: GROUPS.SA },
  { route: "/api/platform/pages/about/image", method: "DELETE", load: () => import("@/app/api/platform/pages/[key]/image/route") as never, params: KEY, permission: "site_pages.update", allowed: GROUPS.SA },
];

runMatrix(ROWS);
