import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ usePathname: () => "/org/o1" }));

import { UpcomingTermsBanner, bannerText, dismissKey } from "@/components/legal/UpcomingTermsBanner";

const cgu = { versionId: "v1", orgId: null, orgName: null, effectiveLabel: "20/12/2026" };
const service = { versionId: "v2", orgId: "o1", orgName: "Alpha", effectiveLabel: "21/12/2026" };

describe("UpcomingTermsBanner", () => {
  it("libellés avec la date formatée par le socle", () => {
    expect(bannerText(cgu)).toBe("Les CGU changent le 20/12/2026");
    expect(bannerText(service)).toBe("Les conditions de service de Alpha changent le 21/12/2026");
  });

  it("clé de mémorisation par version et organisation", () => {
    expect(dismissKey(cgu)).not.toBe(dismissKey(service));
    expect(dismissKey(cgu)).toBe("legal-upcoming-dismissed:v1:");
    expect(dismissKey(service)).toBe("legal-upcoming-dismissed:v2:o1");
  });

  it("rendu initial masqué : aucun écart d'hydratation", () => {
    expect(renderToStaticMarkup(<UpcomingTermsBanner items={[cgu, service]} />)).toBe("");
  });
});
