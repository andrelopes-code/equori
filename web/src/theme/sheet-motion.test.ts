import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/theme/equori.gen.css", "utf8");

describe("sheet motion", () => {
  it("gives every bottom sheet the drawer's slide durations", () => {
    const selectors = selectorsDeclaring("--slotted-drawer-slide-duration");

    expect(selectors).toContain(
      '[data-ui="drawer"][data-mode="overlay"][data-side="bottom"][data-drag]',
    );
    expect(selectors).toContain('[data-presentation="sheet"]');
  });
});

function selectorsDeclaring(token: string): string[] {
  const rules = css.match(/[^{}]+\{[^{}]*\}/g) ?? [];

  return rules
    .filter((rule) => rule.includes(`${token}:`))
    .flatMap((rule) =>
      rule
        .slice(0, rule.indexOf("{"))
        .split(",")
        .map((selector) => selector.trim()),
    );
}
