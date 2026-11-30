import type { components } from "@/api/schema.gen";

type Transaction = components["schemas"]["Transaction"];

export interface PendingRow {
  transaction: Transaction;
  // Minor units of the account's currency, signed as the posting.
  amount: number;
}

export interface PendingGroup {
  date: string;
  // The settled balance after every pending posting up to this date.
  balance: number;
  rows: PendingRow[];
}

// The postings of the account and its sub-accounts (accountIds) that settle after today, one group
// per settlement date in date order, each with the balance after it (A275 PS4).
export function pendingSettlements(
  transactions: Transaction[],
  accountIds: ReadonlySet<string>,
  today: string,
  settled: number,
): PendingGroup[] {
  const byDate = new Map<string, PendingRow[]>();

  for (const transaction of transactions) {
    if (transaction.voided_at !== undefined) continue;

    for (const posting of transaction.postings) {
      const date = posting.settled_on;
      if (!accountIds.has(posting.account_id)) continue;
      if (date === undefined || date <= today) continue;

      const rows = byDate.get(date) ?? [];
      rows.push({ transaction, amount: posting.amount.amount });
      byDate.set(date, rows);
    }
  }

  let balance = settled;

  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, rows]) => {
      balance += rows.reduce((sum, row) => sum + row.amount, 0);

      return { date, balance, rows };
    });
}
