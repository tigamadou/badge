import { describe, it, expect } from "vitest";
import { formatSize, formatDuration, TRIGGER_LABELS } from "../backup-format";

describe("formatSize", () => {
  it("bornes et unites", () => {
    expect(formatSize(null)).toBe("—");
    expect(formatSize(0)).toBe("0 o");
    expect(formatSize(812)).toBe("812 o");
    expect(formatSize(1023)).toBe("1023 o");
    expect(formatSize(1024)).toBe("1 Ko");
    expect(formatSize(4300)).toBe("4,2 Ko");
    expect(formatSize(5 * 1024 * 1024)).toBe("5 Mo");
    expect(formatSize(1.4 * 1024 ** 3)).toBe("1,4 Go");
    expect(formatSize(3 * 1024 ** 4)).toBe("3 To");
    expect(formatSize(2048 * 1024 ** 4).replace(/\s/g, " ")).toBe("2 048 To");
  });
});

describe("formatDuration", () => {
  it("bornes", () => {
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(0)).toBe("0 s");
    expect(formatDuration(42_000)).toBe("42 s");
    expect(formatDuration(59_999)).toBe("59 s");
    expect(formatDuration(60_000)).toBe("1 min 00 s");
    expect(formatDuration(185_000)).toBe("3 min 05 s");
    expect(formatDuration(3_600_000)).toBe("1 h 00 min");
    expect(formatDuration(3_720_000)).toBe("1 h 02 min");
  });
});

it("libelles de declenchement", () => {
  expect(TRIGGER_LABELS).toEqual({ AUTO: "Automatique", MANUAL: "Manuelle" });
});
