import { describe, it, expect } from "vitest";
import { CHANGE_LABELS, STATUS_LABELS } from "../format";

describe("libellés", () => {
  it("couvrent tous les types de changement et statuts", () => {
    expect(Object.keys(CHANGE_LABELS).sort()).toEqual(["INITIAL", "MAJOR", "MINOR"]);
    expect(Object.keys(STATUS_LABELS).sort()).toEqual(["cancelled", "current", "superseded", "upcoming"]);
  });
});
