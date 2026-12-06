import { describe, it, expect } from "vitest";
import {
  hasAnySettingsTab,
  resolveSettingsTab,
  visibleSettingsTabs,
} from "@/lib/platform-settings-tabs";
import { systemRolePermissions } from "@/lib/permissions";

const SA = systemRolePermissions("SUPER_ADMIN");
const AD = systemRolePermissions("STAFF_ADMIN");
const SU = systemRolePermissions("STAFF_SUPPORT");
const OB = systemRolePermissions("STAFF_OBSERVER");
const PR = systemRolePermissions("STAFF_PRINTER");

describe("visibleSettingsTabs", () => {
  it("masque Badge et Impression sur place à l'Observateur et au Support", () => {
    for (const perms of [OB, SU]) {
      expect(visibleSettingsTabs(perms).map((t) => t.value)).toEqual(["email", "security", "subscriptions", "legal", "reasons"]);
    }
  });

  it("montre tous les onglets au Staff admin (Impression sur place en dernier) et au Super admin (Maintenance en dernier)", () => {
    for (const perms of [AD, SA]) {
      expect(visibleSettingsTabs(perms).map((t) => t.value)).toContain("badge");
    }
    const ad = visibleSettingsTabs(AD);
    expect(ad[ad.length - 1].value).toBe("onsite-print");
    const sa = visibleSettingsTabs(SA);
    expect(sa[sa.length - 1].value).toBe("maintenance");
  });

  it("place Informations légales après Abonnements, visible avec settings.read", () => {
    for (const perms of [SA, AD, SU, OB]) {
      const values = visibleSettingsTabs(perms).map((t) => t.value);
      expect(values.indexOf("legal")).toBe(values.indexOf("subscriptions") + 1);
    }
    expect(visibleSettingsTabs(PR).map((t) => t.value)).not.toContain("legal");
  });

  it("réserve Maintenance au Super admin", () => {
    for (const perms of [AD, SU, OB]) {
      expect(visibleSettingsTabs(perms).map((t) => t.value)).not.toContain("maintenance");
    }
  });

  it("ne montre rien à l'Imprimeur", () => {
    expect(visibleSettingsTabs(PR)).toEqual([]);
  });
});

describe("hasAnySettingsTab", () => {
  it("est faux pour l'Imprimeur, vrai pour l'Observateur", () => {
    expect(hasAnySettingsTab(PR)).toBe(false);
    expect(hasAnySettingsTab(OB)).toBe(true);
  });
});

describe("resolveSettingsTab", () => {
  it("retient un onglet connu et visible", () => {
    expect(resolveSettingsTab("reasons", OB)).toBe("reasons");
    expect(resolveSettingsTab("badge", AD)).toBe("badge");
    expect(resolveSettingsTab("legal", OB)).toBe("legal");
  });

  it("retombe sur le premier onglet si absent, inconnu ou non autorisé", () => {
    expect(resolveSettingsTab(undefined, AD)).toBe("email");
    expect(resolveSettingsTab("foo", AD)).toBe("email");
    expect(resolveSettingsTab("badge", OB)).toBe("email");
    expect(resolveSettingsTab("onsite-print", OB)).toBe("email");
    expect(resolveSettingsTab("onsite-print", AD)).toBe("onsite-print");
    expect(resolveSettingsTab("maintenance", AD)).toBe("email");
    expect(resolveSettingsTab("maintenance", SA)).toBe("maintenance");
  });

  it("renvoie null sans aucun onglet visible", () => {
    expect(resolveSettingsTab("email", PR)).toBeNull();
  });
});
