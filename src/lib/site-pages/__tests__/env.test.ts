import { describe, it, expect } from "vitest";
import { isIndexingAllowed, siteBaseUrl } from "../env";

describe("isIndexingAllowed", () => {
  it.each([
    ["prod", true],
    ["PROD", true],
    ["preprod", false],
    ["dev", false],
    ["staging", false],
    [undefined, false],
  ])("BADGE_ENV=%s -> %s", (value, expected) => {
    expect(isIndexingAllowed({ BADGE_ENV: value })).toBe(expected);
  });

  it("lit process.env par défaut", () => {
    expect(typeof isIndexingAllowed()).toBe("boolean");
  });
});

describe("siteBaseUrl", () => {
  it("retire la barre finale et le chemin", () => {
    expect(siteBaseUrl({ NEXTAUTH_URL: "https://badge.example.com/" })).toBe("https://badge.example.com");
    expect(siteBaseUrl({ NEXTAUTH_URL: "https://badge.example.com" })).toBe("https://badge.example.com");
  });

  it("retombe sur localhost si absente ou invalide", () => {
    expect(siteBaseUrl({})).toBe("http://localhost:3785");
    expect(siteBaseUrl({ NEXTAUTH_URL: "pas une url" })).toBe("http://localhost:3785");
  });

  it("lit process.env par défaut", () => {
    expect(siteBaseUrl()).toMatch(/^https?:\/\//);
  });
});
