import { describe, it, expect } from "vitest";
import {
  hasAnySettingsTab,
  resolveSettingsTab,
  visibleSettingsTabs,
} from "@/lib/platform-settings-tabs";
import { systemRolePermissions } from "@/lib/permissions";
import { buildPatch, isEmailValid, invalidEmailKeys } from "@/components/staff/LegalSettingsForm";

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

// Fonctions pures du formulaire de l'onglet Informations légales.

describe("buildPatch", () => {
  it("ne garde que les champs modifiés, rognés", () => {
    const initial = { "editeur.forme": "SARL", "contact.email": "" };
    expect(buildPatch(initial, { "editeur.forme": "SARL", "contact.email": " a@b.fr " })).toEqual({ "contact.email": "a@b.fr" });
    expect(buildPatch(initial, { ...initial })).toEqual({});
    expect(buildPatch(initial, { "editeur.forme": "  ", "contact.email": "" })).toEqual({ "editeur.forme": "" });
  });
});

describe("isEmailValid", () => {
  it("accepte vide ou e-mail, refuse le reste", () => {
    expect(isEmailValid("")).toBe(true);
    expect(isEmailValid("  ")).toBe(true);
    expect(isEmailValid("a@b.fr")).toBe(true);
    expect(isEmailValid("a@b")).toBe(false);
    expect(isEmailValid("nope")).toBe(false);
  });
});

describe("invalidEmailKeys", () => {
  it("liste les champs e-mail invalides", () => {
    const fields = [
      { key: "contact.email", kind: "email" },
      { key: "contact.telephone", kind: "tel" },
    ];
    expect(invalidEmailKeys(fields, { "contact.email": "x", "contact.telephone": "x" })).toEqual(["contact.email"]);
    expect(invalidEmailKeys(fields, { "contact.email": "a@b.fr", "contact.telephone": "" })).toEqual([]);
  });
});
