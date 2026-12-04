import { describe, expect, it } from "vitest";

import type { components } from "@/api/schema.gen";
import { emptyTrade } from "@/features/transactions/trade-entry/trade-draft";
import type { TradeDraft } from "@/features/transactions/trade-entry/trade-draft";
import { saleLimit } from "@/features/transactions/trade-entry/use-trade-entry/sale-limit";

type Position = components["schemas"]["Position"];

const position = { quantity: { amount: 3 } } as Position;

describe("saleLimit", () => {
  it("refuses a sale above the position of the date", () => {
    expect(saleLimit(limitInput({ side: "sell", quantity: 5 }, position))).toBe(
      "exceeds",
    );
  });

  it("refuses a sale of an investment the brokerage does not hold", () => {
    expect(
      saleLimit(limitInput({ side: "sell", quantity: 1 }, undefined)),
    ).toBe("no-position");
  });

  it("refuses nothing before the positions load", () => {
    const input = {
      ...limitInput({ side: "sell", quantity: 5 }, position),
      positionsLoaded: false,
    };

    expect(saleLimit(input)).toBeNull();
  });

  it("refuses nothing while the investment's scale is unknown", () => {
    const input = {
      ...limitInput({ side: "sell", quantity: 5 }, position),
      quantityScale: null,
    };

    expect(saleLimit(input)).toBeNull();
  });

  it("accepts a sale within the position and any purchase", () => {
    expect(
      saleLimit(limitInput({ side: "sell", quantity: 3 }, position)),
    ).toBeNull();
    expect(
      saleLimit(limitInput({ side: "buy", quantity: 5 }, position)),
    ).toBeNull();
  });
});

function limitInput(draft: Partial<TradeDraft>, held: Position | undefined) {
  return {
    draft: { ...emptyTrade("2026-01-05"), ...draft },
    held,
    positionsLoaded: true,
    quantityScale: 0,
  };
}
