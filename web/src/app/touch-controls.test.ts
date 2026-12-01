import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/app.css", "utf8");

// Owner review of 2026-12-01: on a touch screen a 44 px control kept the 10 px sides of the compact
// density, so buttons, menu items and fields read squeezed.
describe("app.css on a touch screen", () => {
  it("gives a control the height and the sides of a native one in every density", () => {
    const rule =
      /@media \(pointer: coarse\) \{\s*html,\s*\[data-slotted-density\] \{([^}]*)\}/.exec(
        css,
      )?.[1] ?? "";

    const tokens: Record<string, string> = {};
    for (const [, name = "", value = ""] of rule.matchAll(
      /(--slotted-[a-z-]+):\s*([^;]+);/g,
    )) {
      tokens[name] = value;
    }

    expect(tokens).toEqual({
      "--slotted-control-height-sm": "36px",
      "--slotted-control-height-md": "40px",
      "--slotted-control-height-lg": "44px",
      "--slotted-control-padding-inline-sm": "12px",
      "--slotted-control-padding-inline-md": "16px",
      "--slotted-control-padding-inline-lg": "20px",
    });
  });
});
