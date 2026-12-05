import { describe, it, expect, vi, afterEach } from "vitest";

const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({ notFound: () => notFound() }));

import StyleguideLayout from "../layout";

describe("StyleguideLayout", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    notFound.mockClear();
  });

  it("répond 404 en production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => StyleguideLayout({ children: "x" })).toThrow("NEXT_NOT_FOUND");
  });

  it.each(["development", "test"])("rend les enfants en %s", (env) => {
    vi.stubEnv("NODE_ENV", env);
    expect(StyleguideLayout({ children: "x" })).toBe("x");
    expect(notFound).not.toHaveBeenCalled();
  });
});
