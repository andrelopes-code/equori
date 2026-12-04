import type { TradeDraft } from "@/features/transactions/trade-entry/trade-draft";
import type { MessageKey } from "@/i18n/catalog.en";

export interface TradeProblemsInput {
  draft: TradeDraft;
  hasBrokerage: boolean;
  instrument: string | null;
  hasPayer: boolean;
  rate: string | null;
  // The reason a correction carries; undefined for a new trade (A227).
  reason: string | undefined;
}

// The message of each field the form asks for before it sends a trade, keyed by the field of the
// request.
export function tradeProblems({
  draft,
  hasBrokerage,
  instrument,
  hasPayer,
  rate,
  reason,
}: TradeProblemsInput): Record<string, MessageKey> {
  const writeOff = draft.side === "write_off";
  const opening = draft.side === "opening";
  const byTotal = draft.priceBasis === "total";

  const problems: Record<string, MessageKey> = {};

  if (!hasBrokerage) {
    problems.brokerage_id = "entry.required.account";
  }

  if (instrument === null) {
    problems.instrument = "trade.required.securityAccount";
  }

  if (!hasPayer && !writeOff && !opening) {
    problems.cash_account_id = "trade.required.cashAccount";
  }

  if (draft.quantity <= 0) {
    problems.quantity = "trade.required.quantity";
  }

  if (rate === null && !byTotal && !writeOff) {
    problems.unit_price = "trade.required.price";
  }

  // A total with no quantity yet has no unit price to derive; the quantity is asked first.
  if (
    rate === null &&
    byTotal &&
    !writeOff &&
    (draft.total === 0 || draft.quantity > 0)
  ) {
    problems.unit_price = "trade.required.total";
  }

  if (reason?.trim() === "") {
    problems.reason = "correct.reasonRequired";
  }

  return problems;
}
