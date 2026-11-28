interface Money {
  amount: number;
  currency: string;
}

interface TransactionSummary {
  id: string;
  date: string;
  description: string;
  postings: readonly { account_id: string; amount: Money }[];
}

// A trade a bank line may pay: its date, its name and its cash posting on the line's account.
export interface CandidateTrade {
  id: string;
  date: string;
  description: string;
  amount: Money;
}

// The trades of the loaded transactions that have a posting on the account, in their order
// (A273 NM10); a transaction still loading is left out.
export function candidateTrades(
  transactions: readonly (TransactionSummary | undefined)[],
  accountId: string,
): CandidateTrade[] {
  return transactions.flatMap((tx) => {
    const cash = tx?.postings.find((p) => p.account_id === accountId);
    if (tx === undefined || cash === undefined) return [];

    return [
      {
        id: tx.id,
        date: tx.date,
        description: tx.description,
        amount: cash.amount,
      },
    ];
  });
}
