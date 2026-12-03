import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/theme/equori.gen.css", "utf8");

describe("sheet motion", () => {
  it("slides every bottom sheet in over 480 ms and out over 260 ms", () => {
    expect(css).toMatch(/--slotted-sheet-slide-duration:\s*480ms/);
    expect(css).toMatch(/--slotted-sheet-exit-duration:\s*260ms/);
    expect(css).not.toMatch(/--slotted-drawer-slide-duration:/);
  });
});
