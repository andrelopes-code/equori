import type { CandidateTrade } from "@/features/accounts/trades-confirm/candidate-trade";

interface Money {
  amount: number;
  currency: string;
}

// A273 NM10: what the selected trades sum to and what they leave to the bank line.
export function tradesTotal(
  selected: readonly string[],
  trades: readonly CandidateTrade[],
  line: Money,
): { total: Money; difference: Money } {
  const total = trades
    .filter((trade) => selected.includes(trade.id))
    .reduce((sum, trade) => sum + trade.amount.amount, 0);

  return {
    total: { amount: total, currency: line.currency },
    difference: { amount: line.amount - total, currency: line.currency },
  };
}
