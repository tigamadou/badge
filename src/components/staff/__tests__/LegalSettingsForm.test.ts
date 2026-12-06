import { describe, it, expect } from "vitest";
import { buildPatch, isEmailValid, invalidEmailKeys } from "@/components/staff/LegalSettingsForm";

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
