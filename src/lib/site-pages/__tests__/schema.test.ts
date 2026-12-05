import { describe, it, expect } from "vitest";
import { sitePagePatchSchema } from "../schema";
import { DESCRIPTION_MAX, TITLE_MAX } from "../limits";

describe("sitePagePatchSchema", () => {
  it("accepte un champ, rogne les chaînes et accepte le vide", () => {
    expect(sitePagePatchSchema.parse({ title: "  Salut  " })).toEqual({ title: "Salut" });
    expect(sitePagePatchSchema.parse({ title: "", description: "   ", noindex: true })).toEqual({
      title: "",
      description: "",
      noindex: true,
    });
  });

  it("refuse un objet vide, un champ inconnu et les dépassements", () => {
    expect(sitePagePatchSchema.safeParse({}).success).toBe(false);
    expect(sitePagePatchSchema.safeParse({ ogImageKey: "x" }).success).toBe(false);
    expect(sitePagePatchSchema.safeParse({ title: "a".repeat(TITLE_MAX + 1) }).success).toBe(false);
    expect(sitePagePatchSchema.safeParse({ description: "a".repeat(DESCRIPTION_MAX + 1) }).success).toBe(false);
    expect(sitePagePatchSchema.safeParse({ title: "a".repeat(TITLE_MAX) }).success).toBe(true);
  });
});
