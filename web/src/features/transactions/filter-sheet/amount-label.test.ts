import { describe, expect, it } from "vitest";

import { amountLabel } from "@/features/transactions/filter-sheet/amount-label";
import type { AmountSummary } from "@/features/transactions/filter-sheet/filter-options";
import type { TFunction } from "@/i18n/i18n-provider";

const t: TFunction = (key, vars) => `${key}|${JSON.stringify(vars ?? {})}`;
const money = (amount: number) => `$${String(amount)}`;

describe("amountLabel", () => {
  it.each<{ name: string; summary: AmountSummary; expected: string }>([
    {
      name: "no bound",
      summary: null,
      expected: "transactions.filters.anyAmount|{}",
    },
    { name: "equal", summary: { kind: "equal", amount: 5 }, expected: "$5" },
    {
      name: "between",
      summary: { kind: "between", min: 5, max: 9 },
      expected: 'transactions.filters.amountBetween|{"min":"$5","max":"$9"}',
    },
    {
      name: "at least",
      summary: { kind: "atLeast", min: 5 },
      expected: 'transactions.filters.amountAtLeast|{"min":"$5"}',
    },
    {
      name: "at most",
      summary: { kind: "atMost", max: 9 },
      expected: 'transactions.filters.amountAtMost|{"max":"$9"}',
    },
  ])("writes $name", ({ summary, expected }) => {
    expect(amountLabel(summary, money, t)).toBe(expected);
  });
});
