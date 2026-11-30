import type { components } from "@/api/schema.gen";

type Account = components["schemas"]["Account"];
type Money = components["schemas"]["Money"];
type Transaction = components["schemas"]["Transaction"];

export interface NoteCostsOrder {
  transactionId: string;
  code: string;
  side: "buy" | "sell";
  quantity: Money;
  gross: Money;
}

export interface NoteCostsGroup {
  // The note id, or the transaction id of a trade alone.
  id: string;
  // The trade date, YYYY-MM-DD.
  date: string;
  // The currency of the gross of the trades: the cash currency of the group.
  currency: string;
  // The instrument of each trade, in the order of the orders.
  codes: string[];
  sale: boolean;
  orders: NoteCostsOrder[];
}

// The trades whose costs wait for the brokerage note (TC1), one group per note (TC5): buys first,
// then sales, by transaction id; groups by date, then id.
export function noteCostsGroups(
  transactions: readonly Transaction[],
  accounts: readonly Account[],
): NoteCostsGroup[] {
  const codes = new Map(
    accounts.map((account) => [account.id, account.currency]),
  );
  const byGroup = new Map<string, NoteCostsGroup>();

  for (const tx of transactions) {
    const { trade } = tx;
    if (
      trade?.costs_pending !== true ||
      (trade.side !== "buy" && trade.side !== "sell")
    ) {
      continue;
    }

    const id = trade.note_id ?? tx.id;
    const group = byGroup.get(id) ?? {
      id,
      date: tx.date,
      currency: trade.gross.currency,
      codes: [],
      sale: false,
      orders: [],
    };
    group.orders.push({
      transactionId: tx.id,
      code: codes.get(trade.account_id) ?? trade.quantity.currency,
      side: trade.side,
      quantity: trade.quantity,
      gross: trade.gross,
    });
    byGroup.set(id, group);
  }

  return [...byGroup.values()]
    .map(ordered)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

function ordered(group: NoteCostsGroup): NoteCostsGroup {
  const orders = [...group.orders].sort(
    (a, b) =>
      Number(a.side === "sell") - Number(b.side === "sell") ||
      a.transactionId.localeCompare(b.transactionId),
  );

  return {
    ...group,
    sale: orders.some((order) => order.side === "sell"),
    codes: orders.map((order) => order.code),
    orders,
  };
}
