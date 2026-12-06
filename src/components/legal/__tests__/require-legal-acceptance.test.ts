import { describe, it, expect, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({ pathname: null as string | null }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(state.pathname ? { "x-pathname": state.pathname } : {}),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

import { requireLegalAcceptance } from "@/components/legal/require-legal-acceptance";
import { systemRoleId } from "@/lib/permissions/db";
import { prisma } from "@/lib/prisma";
import { makeLegalVersion, makeOrg, makeStaff, makeUser, seedFactories } from "@/test/factories";

const past = new Date(Date.now() - 86_400_000);
const future = new Date(Date.now() + 10 * 86_400_000);

beforeEach(() => {
  seedFactories(4702);
  state.pathname = null;
});

describe("requireLegalAcceptance", () => {
  it("redirige vers l'écran avec le chemin courant de x-pathname", async () => {
    const user = await makeUser();
    await makeLegalVersion("terms", { effectiveAt: past });
    state.pathname = "/org/abc/events?page=2";
    await expect(requireLegalAcceptance({ userId: user.id, fallbackPath: "/org/abc" })).rejects.toThrow(
      "NEXT_REDIRECT:/conditions/accepter?retour=%2Forg%2Fabc%2Fevents%3Fpage%3D2",
    );
  });

  it("retombe sur fallbackPath sans en-tête", async () => {
    const user = await makeUser();
    await makeLegalVersion("terms", { effectiveAt: past });
    await expect(requireLegalAcceptance({ userId: user.id, fallbackPath: "/account" })).rejects.toThrow(
      "NEXT_REDIRECT:/conditions/accepter?retour=%2Faccount",
    );
  });

  it("ne redirige pas un staff", async () => {
    const staff = await makeStaff("SUPER_ADMIN");
    await makeLegalVersion("terms", { effectiveAt: past });
    expect((await requireLegalAcceptance({ userId: staff.id, fallbackPath: "/account" })).blocking).toEqual([]);
  });

  it("ne redirige pas un membre non propriétaire (waitingOrgs) ni pour une version à venir", async () => {
    const org = await makeOrg();
    const member = await makeUser();
    await prisma.orgMembership.create({
      data: { userId: member.id, orgId: org.id, roleId: await systemRoleId(prisma, "MANAGER"), role: "MANAGER" },
    });
    await makeLegalVersion("service-terms", { effectiveAt: past });
    await makeLegalVersion("terms", { effectiveAt: future });
    const status = await requireLegalAcceptance({ userId: member.id, fallbackPath: "/org/x" });
    expect(status.waitingOrgs).toHaveLength(1);
    expect(status.upcoming).toHaveLength(1);
    expect(status.blocking).toEqual([]);
  });
});
