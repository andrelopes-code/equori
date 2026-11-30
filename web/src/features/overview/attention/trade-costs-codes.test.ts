import { describe, expect, it } from "vitest";

import { shownCodes } from "@/features/overview/attention/trade-costs-codes";

describe("shownCodes", () => {
  it.each([
    [[], ""],
    [["PETR4"], "PETR4"],
    [["LFTB11", "B5P211"], "LFTB11, B5P211"],
    [["PETR4", "VALE3", "MXRF11"], "PETR4 +2"],
  ])("writes %j as %s", (codes, text) => {
    expect(shownCodes(codes)).toBe(text);
  });
});
