import { describe, expect, it } from "vitest";

import {
  bounds,
  withBound,
} from "@/features/categories/rule-editor/condition-value/condition-bounds";

describe("bounds", () => {
  it("reads the two bounds of a range value", () => {
    expect(bounds([3, 9])).toEqual([3, 9]);
  });

  it("reads an empty range as two empty bounds", () => {
    expect(bounds(null)).toEqual([null, null]);
  });
});

describe("withBound", () => {
  it("replaces the lower bound and keeps the upper one", () => {
    expect(withBound([3, 9], 0, 4)).toEqual([4, 9]);
  });

  it("replaces the upper bound and keeps the lower one", () => {
    expect(withBound([3, 9], 1, 10)).toEqual([3, 10]);
  });

  it("writes a missing bound as null", () => {
    expect(withBound([3], 0, 4)).toEqual([4, null]);
  });
});
