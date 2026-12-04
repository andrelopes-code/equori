import type { components } from "@/api/schema.gen";
import { useBrokerages } from "@/features/transactions/brokerage-account/use-brokerages";
import type { TradeDraft } from "@/features/transactions/trade-entry/trade-draft";

type Account = components["schemas"]["Account"];

interface TradeAccountsInput {
  draft: TradeDraft;
  // The account the route names, if any.
  accountId: string | null;
  accounts: Account[] | undefined;
  base: string | undefined;
}

// The brokerage, investment and cash account of the trade, and the currency its cash moves in.
export function useTradeAccounts({
  draft,
  accountId,
  accounts,
  base,
}: TradeAccountsInput) {
  // A route that names a holding account stands for its brokerage and its investment.
  const holding = accounts?.find((account) => account.id === accountId);
  const preset =
    holding?.parent_id === undefined
      ? null
      : { brokerageId: holding.parent_id, instrument: holding.currency };
  const unchosen = draft.brokerageId === null && draft.instrument === null;
  const chosen = unchosen && preset !== null ? preset : draft;
  const instrument = chosen.instrument;

  const state = useBrokerages(
    chosen.brokerageId,
    instrument,
    instrument === null ? [] : [instrument],
  );

  // An opening moves no cash and is priced in the quote currency of the instrument (FC1).
  const payer =
    state.payers.find((account) => account.id === draft.cashAccountId) ??
    state.payer;
  const quoted = draft.side === "opening" ? state.quote : payer?.currency;
  const cashCurrency = quoted ?? base;
  const foreign = cashCurrency !== undefined && cashCurrency !== base;
  const exchangeRate = foreign ? (draft.exchangeRate ?? null) : null;

  return { state, instrument, payer, cashCurrency, foreign, exchangeRate };
}
