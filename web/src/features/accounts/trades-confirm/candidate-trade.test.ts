import { describe, expect, it } from "vitest";

import { candidateTrades } from "@/features/accounts/trades-confirm/candidate-trade";

describe("candidateTrades", () => {
  it("keeps each loaded trade with its cash posting on the account (A273 NM10)", () => {
    const tx = {
      id: "a",
      date: "2026-10-20",
      description: "PETR4",
      postings: [
        { account_id: "bank", amount: { amount: -30000, currency: "BRL" } },
        { account_id: "petr4", amount: { amount: 100, currency: "PETR4" } },
      ],
    };
    const elsewhere = { ...tx, id: "b", postings: tx.postings.slice(1) };

    expect(candidateTrades([tx, undefined, elsewhere], "bank")).toEqual([
      {
        id: "a",
        date: "2026-10-20",
        description: "PETR4",
        amount: { amount: -30000, currency: "BRL" },
      },
    ]);
  });
});
