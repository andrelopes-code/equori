import { describe, expect, it } from "vitest";

import { previewAssertion } from "@/features/accounts/reconciliation/assertion-preview";

describe("previewAssertion", () => {
  it.each([
    ["equal balances", 1000, 1000, "auto", 0, "reconciled"],
    ["positive difference, automatic yield", 1050, 1000, "auto", 50, "yield"],
    ["positive difference, no yield", 1050, 1000, "none", 50, "open"],
    ["negative difference, automatic yield", 950, 1000, "auto", -50, "open"],
    ["no settled balance yet", 500, 0, "auto", 500, "open"],
    ["liability owes more", -1200, -1000, "none", -200, "open"],
  ] as const)("%s", (_, asserted, settled, mode, difference, kind) => {
    expect(previewAssertion(asserted, settled, mode)).toEqual({
      difference,
      kind,
    });
  });
});
