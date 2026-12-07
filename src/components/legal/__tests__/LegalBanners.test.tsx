import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ usePathname: () => "/org/o1" }));

import { LegalBanners } from "@/components/legal/LegalBanners";
import type { AcceptanceStatus, PendingAcceptance } from "@/lib/legal/acceptance";

const status = (over: Partial<AcceptanceStatus> = {}): AcceptanceStatus => ({ blocking: [], upcoming: [], waitingOrgs: [], ...over });
const render = (s: AcceptanceStatus, orgId?: string) => renderToStaticMarkup(<LegalBanners status={s} orgId={orgId} />);

describe("LegalBanners", () => {
  it("rien sans organisation en attente ni version à venir", () => {
    expect(render(status(), "o1")).toBe("");
  });

  it("bandeau d'organisation filtré par orgId, aucun dans /account", () => {
    const s = status({
      waitingOrgs: [
        { orgId: "o1", orgName: "Alpha" },
        { orgId: "o2", orgName: "Beta" },
      ],
    });
    const html = render(s, "o1");
    expect(html).toContain('role="status"');
    expect(html).toContain("acceptées par un propriétaire de Alpha.");
    expect(html).not.toContain("Beta");
    expect(render(s)).toBe("");
  });

  it("une version à venir est rendue masquée (le bandeau apparaît après montage)", () => {
    const upcoming: PendingAcceptance = {
      documentKey: "terms", versionId: "v", versionNumber: 2, change: "MAJOR",
      effectiveAt: new Date("2026-12-20T00:00:00Z"), orgId: null, orgName: null,
    };
    expect(render(status({ upcoming: [upcoming] }))).toBe("");
  });

  it("ignore les conditions de service à venir d'une autre organisation", () => {
    const other: PendingAcceptance = {
      documentKey: "service-terms", versionId: "v", versionNumber: 2, change: "MAJOR",
      effectiveAt: new Date("2026-12-20T00:00:00Z"), orgId: "o2", orgName: "Beta",
    };
    expect(render(status({ upcoming: [other] }), "o1")).toBe("");
    expect(render(status({ upcoming: [other] }))).toBe("");
  });
});
