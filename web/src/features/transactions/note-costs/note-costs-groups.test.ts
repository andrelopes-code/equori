import { describe, expect, it } from "vitest";

import { noteCostsGroups } from "@/features/transactions/note-costs/note-costs-groups";

const qty = (amount: number, currency: string) => ({ amount, currency });
const brl = (amount: number) => ({ amount, currency: "BRL" });
const holding = (id: string, currency: string) => ({ id, currency }) as never;
const accounts = [
  holding("h-petr", "PETR4"),
  holding("h-vale", "VALE3"),
  holding("h-mxrf", "MXRF11"),
];

function trade(
  id: string,
  date: string,
  account: string,
  side: "buy" | "sell",
  extra: { note?: string; pending?: boolean } = {},
) {
  return {
    id,
    date,
    trade: {
      costs_pending: extra.pending ?? true,
      ...(extra.note === undefined ? {} : { note_id: extra.note }),
      account_id: account,
      side,
      quantity: qty(100, "X"),
      gross: brl(3000),
    },
  } as never;
}

describe("noteCostsGroups", () => {
  it("joins the trades of one note into one group with every code", () => {
    const groups = noteCostsGroups(
      [
        trade("t2", "2026-10-10", "h-vale", "buy", { note: "n1" }),
        trade("t1", "2026-10-10", "h-petr", "buy", { note: "n1" }),
      ],
      accounts,
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      id: "n1",
      date: "2026-10-10",
      currency: "BRL",
      codes: ["PETR4", "VALE3"],
      sale: false,
    });
    expect(groups[0]?.orders.map((o) => o.transactionId)).toEqual(["t1", "t2"]);
  });

  it("makes a group of a trade alone with the transaction id", () => {
    const groups = noteCostsGroups(
      [trade("t1", "2026-10-10", "h-petr", "buy")],
      accounts,
    );

    expect(groups.map((g) => g.id)).toEqual(["t1"]);
  });

  it("keeps two notes of one date apart, ordered by id", () => {
    const groups = noteCostsGroups(
      [
        trade("t2", "2026-10-10", "h-vale", "buy", { note: "nb" }),
        trade("t1", "2026-10-10", "h-petr", "buy", { note: "na" }),
        trade("t3", "2026-10-09", "h-mxrf", "buy", { note: "nz" }),
      ],
      accounts,
    );

    expect(groups.map((g) => g.id)).toEqual(["nz", "na", "nb"]);
  });

  it("marks a group with a sale and lists the buys first", () => {
    const groups = noteCostsGroups(
      [
        trade("t1", "2026-10-10", "h-petr", "sell", { note: "n1" }),
        trade("t2", "2026-10-10", "h-vale", "buy", { note: "n1" }),
      ],
      accounts,
    );

    expect(groups[0]?.sale).toBe(true);
    expect(groups[0]?.orders.map((o) => o.side)).toEqual(["buy", "sell"]);
    expect(groups[0]?.codes).toEqual(["VALE3", "PETR4"]);
  });

  it("leaves out the trades whose costs are known", () => {
    const groups = noteCostsGroups(
      [trade("t1", "2026-10-10", "h-petr", "buy", { pending: false })],
      accounts,
    );

    expect(groups).toEqual([]);
  });
});
