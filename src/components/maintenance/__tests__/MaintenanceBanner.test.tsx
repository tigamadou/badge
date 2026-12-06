import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { prisma } from "@/lib/prisma";
import { makeStaff, makeUser } from "@/test/factories";
import * as lib from "@/lib/maintenance-mode";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { getServerSession } from "next-auth";
import { MaintenanceBanner } from "@/components/maintenance/MaintenanceBanner";

async function render() {
  return renderToStaticMarkup(<>{await MaintenanceBanner()}</>);
}

async function setEnabled(enabled: boolean) {
  await prisma.platformSettings.upsert({
    where: { id: "singleton" },
    update: { maintenanceEnabled: enabled },
    create: { id: "singleton", maintenanceEnabled: enabled },
  });
}

describe("MaintenanceBanner", () => {
  beforeEach(() => vi.mocked(getServerSession).mockReset());
  afterEach(() => vi.restoreAllMocks());

  it("inactif : rien", async () => {
    await setEnabled(false);
    expect(await render()).toBe("");
  });

  it("actif sans session : bandeau sans lien", async () => {
    await setEnabled(true);
    vi.mocked(getServerSession).mockResolvedValue(null);
    const html = await render();
    expect(html).toContain("Mode maintenance activé");
    expect(html).toContain('role="status"');
    expect(html).not.toContain("/platform/settings");
  });

  it("actif, utilisateur sans droit : sans lien", async () => {
    await setEnabled(true);
    const u = await makeStaff("STAFF_ADMIN");
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id } } as never);
    expect(await render()).not.toContain("/platform/settings");
    const v = await makeUser();
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: v.id } } as never);
    expect(await render()).not.toContain("Régler");
  });

  it("actif, session d'un compte inconnu : sans lien", async () => {
    await setEnabled(true);
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: "inconnu" } } as never);
    expect(await render()).not.toContain("Régler");
  });

  it("actif, Super admin : lien de réglage", async () => {
    await setEnabled(true);
    const u = await makeStaff("SUPER_ADMIN");
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id } } as never);
    const html = await render();
    expect(html).toContain('href="/platform/settings?tab=maintenance"');
    expect(html).toContain("Régler");
  });

  it("lecture en panne : rien", async () => {
    vi.spyOn(lib, "readMaintenanceState").mockRejectedValue(new Error("db"));
    expect(await render()).toBe("");
  });
});
