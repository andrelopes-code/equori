import { describe, expect, it } from "vitest";

import type { components } from "@/api/schema.gen";
import {
  cashEffect,
  estimatedResult,
  soldCost,
} from "@/features/transactions/entry-model/trade-math";
import { tradeBaseAmount } from "@/features/transactions/trade-entry/base-amount";
import { emptyTrade } from "@/features/transactions/trade-entry/trade-draft";
import type { TradeDraft } from "@/features/transactions/trade-entry/trade-draft";
import { tradeFigures } from "@/features/transactions/trade-entry/use-trade-entry/trade-figures";
import type { TradeFiguresInput } from "@/features/transactions/trade-entry/use-trade-entry/trade-figures";
import { unitPriceOfTotal } from "@/features/transactions/trade-entry/unit-price-of-total";

type Position = components["schemas"]["Position"];

const averageCost = { method: "average", lots: [] };

describe("tradeFigures", () => {
  it("prices a purchase from the typed unit price", () => {
    const figures = tradeFigures(input({ quantity: 10, unitPrice: "2.50" }));

    expect(figures.rate).toBe("2.50");
    expect(figures.gross).toBe(2500);
    expect(figures.cashEffect).toBe(cashEffect("buy", 2500, 0, 0));
    expect(figures.cost).toBeNull();
    expect(figures.result).toBeNull();
    expect(figures.baseAmount).toBeNull();
  });

  it("takes the stored price of the date while no price is typed", () => {
    const figures = tradeFigures({
      ...input({ quantity: 10 }),
      storedPrice: "3",
    });

    expect(figures.price).toBe("3");
    expect(figures.gross).toBe(3000);
  });

  it("derives the unit price of an order typed by its total", () => {
    const figures = tradeFigures(
      input({ quantity: 10, priceBasis: "total", total: 2500 }),
    );

    expect(figures.byTotal).toBe(true);
    expect(figures.rate).toBe(unitPriceOfTotal(2500, 2, 10, 0));
  });

  it("leaves a trade without a price unpriced", () => {
    const figures = tradeFigures(input({ quantity: 10 }));

    expect(figures.rate).toBeNull();
    expect(figures.gross).toBeNull();
    expect(figures.cashEffect).toBeNull();
  });

  it("counts taxes on a sale only", () => {
    const figures = tradeFigures(
      input({ quantity: 10, unitPrice: "1", taxes: 50 }),
    );

    expect(figures.taxes).toBe(0);
  });

  it("moves no cash for a write-off or an opening", () => {
    const writeOff = tradeFigures(
      input({ side: "write_off", quantity: 1, unitPrice: "1" }),
    );
    const opening = tradeFigures(
      input({ side: "opening", quantity: 1, unitPrice: "1" }),
    );

    expect(writeOff.cashEffect).toBeNull();
    expect(opening.cashEffect).toBeNull();
  });

  it("estimates the cost and the result of a sale within the position", () => {
    const draft = {
      side: "sell" as const,
      quantity: 4,
      unitPrice: "5",
      fees: 10,
      taxes: 3,
    };

    const figures = tradeFigures({
      ...input(draft),
      held: held(10, 3000),
      lots: averageCost,
    });

    const cost = soldCost(averageCost, 3000, 4, 10);

    expect(figures.cost).toBe(cost);
    expect(figures.result).toBe(estimatedResult(2000, 10, cost));
    expect(figures.cashEffect).toBe(cashEffect("sell", 2000, 10, 3));
  });

  it("estimates no cost for a sale above the position", () => {
    const draft = { side: "sell" as const, quantity: 12, unitPrice: "5" };

    const figures = tradeFigures({
      ...input(draft),
      held: held(10, 3000),
      lots: averageCost,
    });

    expect(figures.cost).toBeNull();
  });

  it("converts the cash of a foreign trade at the typed rate", () => {
    const draft = { quantity: 10, unitPrice: "2", fees: 5 };

    const figures = tradeFigures({
      ...input(draft),
      foreign: true,
      exchangeRate: "5.1",
    });

    const parts = { gross: 2000, fees: 5, taxes: 0 };

    expect(figures.baseAmount).toBe(tradeBaseAmount("buy", parts, 2, "5.1", 2));
  });

  it("converts nothing for a foreign write-off", () => {
    const draft = { side: "write_off" as const, quantity: 10, unitPrice: "2" };

    const figures = tradeFigures({
      ...input(draft),
      foreign: true,
      exchangeRate: "5.1",
    });

    expect(figures.baseAmount).toBeNull();
  });
});

function input(draft: Partial<TradeDraft>): TradeFiguresInput {
  return {
    draft: { ...emptyTrade("2026-01-05"), ...draft },
    storedPrice: undefined,
    held: undefined,
    lots: undefined,
    quantityScale: 0,
    cashScale: 2,
    baseScale: 2,
    foreign: false,
    exchangeRate: null,
  };
}

function held(quantity: number, costBasis: number): Position {
  return {
    quantity: { amount: quantity },
    cost_basis: { amount: costBasis },
  } as Position;
}
