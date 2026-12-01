import { describe, expect, it } from "vitest";

import {
  stackedLayout,
  withVisibility,
} from "@/features/overview/pages/stacked-layout";

describe("stackedLayout", () => {
  it("stacks the widgets in the given order and keeps the stored hidden ones", () => {
    const stored = [
      { key: "goals", x: 0, y: 0, w: 6, h: 4 },
      { key: "spending", x: 8, y: 0, w: 4, h: 5, hidden: true },
      { key: "attention", x: 8, y: 9, w: 4, h: 8 },
    ];
    const widgets = [
      { value: "attention", defaultColumns: 4, defaultRows: 8 },
      { value: "spending", defaultColumns: 4, defaultRows: 5 },
      { value: "assets", defaultColumns: 4, defaultRows: 2 },
      { value: "goals", defaultColumns: 6, defaultRows: 4 },
    ];

    const layout = stackedLayout(widgets, stored);

    expect(layout).toEqual([
      { key: "attention", x: 0, y: 0, w: 4, h: 8 },
      { key: "spending", x: 0, y: 8, w: 4, h: 5, hidden: true },
      { key: "assets", x: 0, y: 8, w: 4, h: 2 },
      { key: "goals", x: 0, y: 10, w: 6, h: 4 },
    ]);
  });
});

describe("withVisibility", () => {
  it("takes only the hidden state of the stacked layout into the stored one", () => {
    const stored = [
      { key: "goals", x: 0, y: 0, w: 6, h: 4 },
      { key: "spending", x: 8, y: 0, w: 4, h: 5, hidden: true },
    ];
    const next = [
      { key: "goals", x: 0, y: 7, w: 6, h: 4, hidden: true },
      { key: "spending", x: 0, y: 0, w: 4, h: 5 },
      { key: "assets", x: 0, y: 5, w: 4, h: 2, hidden: true },
      { key: "income", x: 0, y: 2, w: 4, h: 2 },
    ];

    const layout = withVisibility(stored, next);

    expect(layout).toEqual([
      { key: "goals", x: 0, y: 0, w: 6, h: 4, hidden: true },
      { key: "spending", x: 8, y: 0, w: 4, h: 5 },
      { key: "assets", x: 0, y: 5, w: 4, h: 2, hidden: true },
    ]);
  });
});
