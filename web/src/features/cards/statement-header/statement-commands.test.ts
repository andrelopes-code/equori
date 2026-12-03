import { describe, expect, it } from "vitest";

import { statementCommands } from "@/features/cards/statement-header/statement-commands";

describe("statementCommands", () => {
  it.each([
    [
      "open",
      false,
      { finance: false, reconcile: false, facts: true, pay: true },
    ],
    [
      "closed",
      false,
      { finance: true, reconcile: true, facts: true, pay: true },
    ],
    [
      "closed",
      true,
      { finance: true, reconcile: false, facts: true, pay: true },
    ],
    [
      "overdue",
      false,
      { finance: true, reconcile: true, facts: true, pay: true },
    ],
    [
      "partially_paid",
      false,
      { finance: true, reconcile: true, facts: true, pay: true },
    ],
    [
      "paid",
      false,
      { finance: false, reconcile: false, facts: true, pay: false },
    ],
    [
      "financed",
      false,
      { finance: false, reconcile: false, facts: false, pay: false },
    ],
  ] as const)(
    "offers on a %s statement (reconciled %s) %o",
    (status, reconciled, want) => {
      expect(statementCommands({ status, reconciled })).toEqual(want);
    },
  );

  it("offers nothing while the statement loads", () => {
    expect(statementCommands(undefined)).toEqual({
      finance: false,
      reconcile: false,
      facts: false,
      pay: false,
    });
  });
});
