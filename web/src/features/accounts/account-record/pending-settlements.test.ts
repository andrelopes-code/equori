import { describe, expect, it } from "vitest";

import type { components } from "@/api/schema.gen";
import { pendingSettlements } from "@/features/accounts/account-record/pending-settlements";

type Transaction = components["schemas"]["Transaction"];

const bank = "bank";
const tree = new Set([bank, "bank-cdb"]);
const today = "2026-11-30";

// A275 PS4: the groups of the popover and the balance after each settlement date.
describe("pendingSettlements", () => {
  it("groups the account's postings by settlement date, with the balance after each", () => {
    const etfA = trade("a", "2026-12-01", -11568);
    const etfB = trade("b", "2026-12-01", -12977);
    const stock = trade("c", "2026-12-02", -61673);

    const got = pendingSettlements([stock, etfB, etfA], tree, today, 115540);

    expect(
      got.map((g) => ({
        date: g.date,
        balance: g.balance,
        rows: g.rows.map((r) => [r.transaction.id, r.amount]),
      })),
    ).toEqual([
      {
        date: "2026-12-01",
        balance: 90995,
        rows: [
          ["b", -12977],
          ["a", -11568],
        ],
      },
      { date: "2026-12-02", balance: 29322, rows: [["c", -61673]] },
    ]);
  });

  it("leaves out settled, voided and other accounts' postings", () => {
    const settled = trade("settled", today, -100);
    const voided = { ...trade("voided", "2026-12-01", -200), voided_at: "x" };
    const other = trade("other", "2026-12-01", -300, "savings");

    expect(
      pendingSettlements([settled, voided, other], tree, today, 1000),
    ).toEqual([]);
  });

  // The balance of a parent sums its sub-accounts (A76), so their postings count too.
  it("counts the postings of a sub-account", () => {
    const child = trade("child", "2026-12-01", -500, "bank-cdb");

    const got = pendingSettlements([child], tree, today, 1000);

    expect(got.map((g) => [g.date, g.balance])).toEqual([["2026-12-01", 500]]);
  });
});

function trade(
  id: string,
  settledOn: string,
  amount: number,
  account = bank,
): Transaction {
  return {
    id,
    date: today,
    postings: [
      {
        id: `${id}-cash`,
        account_id: account,
        amount: { amount, currency: "BRL" },
        weight: { amount, currency: "BRL" },
        status: "pending",
        settled_on: settledOn,
      },
    ],
  } as Transaction;
}
