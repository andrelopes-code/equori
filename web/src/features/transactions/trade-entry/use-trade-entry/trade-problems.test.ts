import { describe, expect, it } from "vitest";

import { emptyTrade } from "@/features/transactions/trade-entry/trade-draft";
import type { TradeDraft } from "@/features/transactions/trade-entry/trade-draft";
import { tradeProblems } from "@/features/transactions/trade-entry/use-trade-entry/trade-problems";
import type { TradeProblemsInput } from "@/features/transactions/trade-entry/use-trade-entry/trade-problems";

describe("tradeProblems", () => {
  it("asks for every missing part of a purchase", () => {
    expect(tradeProblems(problemsInput({}))).toEqual({
      brokerage_id: "entry.required.account",
      instrument: "trade.required.securityAccount",
      cash_account_id: "trade.required.cashAccount",
      quantity: "trade.required.quantity",
      unit_price: "trade.required.price",
    });
  });

  it("asks a write-off for no cash account and no price", () => {
    const problems = tradeProblems(problemsInput({ side: "write_off" }));

    expect(problems.cash_account_id).toBeUndefined();
    expect(problems.unit_price).toBeUndefined();
  });

  it("asks an opening for no cash account", () => {
    expect(
      tradeProblems(problemsInput({ side: "opening" })).cash_account_id,
    ).toBeUndefined();
  });

  it("asks an order by its total for the total", () => {
    const problems = tradeProblems(
      problemsInput({ priceBasis: "total", total: 0 }),
    );

    expect(problems.unit_price).toBe("trade.required.total");
  });

  it("waits for the quantity before asking a typed total for its price", () => {
    const problems = tradeProblems(
      problemsInput({ priceBasis: "total", total: 900 }),
    );

    expect(problems.unit_price).toBeUndefined();
  });

  it("asks a correction for its reason", () => {
    const input = { ...problemsInput({}), reason: " " };

    expect(tradeProblems(input).reason).toBe("correct.reasonRequired");
  });

  it("finds nothing missing in a complete purchase", () => {
    const input: TradeProblemsInput = {
      draft: { ...emptyTrade("2026-01-05"), quantity: 1 },
      hasBrokerage: true,
      instrument: "PETR4",
      hasPayer: true,
      rate: "10",
      reason: undefined,
    };

    expect(tradeProblems(input)).toEqual({});
  });
});

function problemsInput(draft: Partial<TradeDraft>): TradeProblemsInput {
  return {
    draft: { ...emptyTrade("2026-01-05"), ...draft },
    hasBrokerage: false,
    instrument: null,
    hasPayer: false,
    rate: null,
    reason: undefined,
  };
}
