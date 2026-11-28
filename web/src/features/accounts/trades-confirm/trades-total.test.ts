import { describe, expect, it } from "vitest";

import { tradesTotal } from "@/features/accounts/trades-confirm/trades-total";

const brl = (amount: number) => ({ amount, currency: "BRL" });

describe("tradesTotal", () => {
  const trades = [
    { id: "a", date: "2026-10-20", description: "PETR4", amount: brl(-30000) },
    { id: "b", date: "2026-10-20", description: "VALE3", amount: brl(-20000) },
  ];

  it("is the line when the selection sums to it (A273 NM10)", () => {
    expect(tradesTotal(["a", "b"], trades, brl(-50000))).toEqual({
      total: brl(-50000),
      difference: brl(0),
    });
  });

  it("states what the selection leaves to the line", () => {
    expect(tradesTotal(["a"], trades, brl(-50000))).toEqual({
      total: brl(-30000),
      difference: brl(-20000),
    });
  });

  it("counts nothing for an id the trades do not hold", () => {
    expect(tradesTotal(["c"], trades, brl(-50000))).toEqual({
      total: brl(0),
      difference: brl(-50000),
    });
  });
});
