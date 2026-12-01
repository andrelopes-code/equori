import type { components } from "@/api/schema.gen";
import { shiftDate } from "@/i18n/format";

type Money = components["schemas"]["Money"];

export interface ChartRow {
  date: string;
  balance: number | null;
  projection: number | null;
}

// One settlement date of the account and the sum of its pending postings (A275 PS7).
export interface PendingSettlement {
  date: string;
  amount: number;
}

// One row per day: the recorded balance up to today, then the balance the expected entries
// leave, carried from one entry to the next, so the axis keeps one step per day on both sides.
// The projection starts from the booked balance, which already holds the pending settlements;
// each one is added back until its settlement date, so the line drops on the day the bank
// debits (A275 PS7).
export function balanceChartRows(
  history: readonly { date: string; balance: Money }[],
  projection:
    | { opening: Money; points: readonly { date: string; balance: Money }[] }
    | undefined,
  today: string,
  to: string,
  pending: readonly PendingSettlement[] = [],
): ChartRow[] {
  const rows: ChartRow[] = history.map((point) => ({
    date: point.date,
    balance: point.balance.amount,
    projection:
      projection !== undefined && point.date === today
        ? point.balance.amount
        : null,
  }));
  if (projection === undefined) return rows;
  let carried = projection.opening.amount;
  let next = 0;
  const points = projection.points;
  for (let day = shiftDate(today, 1); day <= to; day = shiftDate(day, 1)) {
    while (next < points.length && (points[next]?.date ?? "") <= day) {
      carried = points[next]?.balance.amount ?? carried;
      next += 1;
    }
    const unsettled = pending
      .filter((settlement) => settlement.date > day)
      .reduce((sum, settlement) => sum - settlement.amount, 0);

    rows.push({ date: day, balance: null, projection: carried + unsettled });
  }
  return rows;
}
