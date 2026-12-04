import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MySpaceLink } from "../MySpaceLink";

describe("MySpaceLink", () => {
  it("rendu initial vide", () => {
    expect(renderToStaticMarkup(<MySpaceLink />)).toBe("");
  });
});
