import { useQuery } from "@tanstack/react-query";

import { useApi } from "@/api/api-context";
import type { components } from "@/api/schema.gen";
import {
  accountLotsQuery,
  accountsQuery,
  accountWithholdingQuery,
  balanceQuery,
  positionsQuery,
} from "@/features/accounts";
import { pricesQuery } from "@/features/instruments";
import { settingsQuery, useScale } from "@/features/setup";
import { shortfall } from "@/features/transactions/brokerage-account/cash-state";
import {
  balanceWithout,
  positionWithout,
} from "@/features/transactions/correction/without-original";
import type { NewTransactionSearch } from "@/features/transactions/model/search";
import { emptyTrade } from "@/features/transactions/trade-entry/trade-draft";
import type { TradeDraft } from "@/features/transactions/trade-entry/trade-draft";
import { saleLimit } from "@/features/transactions/trade-entry/use-trade-entry/sale-limit";
import { tradeFigures } from "@/features/transactions/trade-entry/use-trade-entry/trade-figures";
import { useTradeAccounts } from "@/features/transactions/trade-entry/use-trade-entry/use-trade-accounts";
import { useTradeDraft } from "@/features/transactions/trade-entry/use-trade-entry/use-trade-draft";
import { useTradeSubmit } from "@/features/transactions/trade-entry/use-trade-entry/use-trade-submit";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

type Account = components["schemas"]["Account"];
type Position = components["schemas"]["Position"];
type Transaction = components["schemas"]["Transaction"];

// A227: the stored trade a correction replaces, the form it opens on and the reason typed.
export interface TradeCorrection {
  transaction: Transaction;
  start: TradeDraft;
  reason: string;
}

export interface TradeView {
  base: string | undefined;
  brokerages: Account[];
  brokerage: Account | undefined;
  instrument: string | null;
  // The codes the brokerage holds, for a sale; null for a purchase.
  heldCodes: string[] | null;
  payers: Account[];
  payer: Account | undefined;
  baseCash: boolean;
  // The currency of the cash and the price: the base, or the quote currency of the instrument
  // for a payer or an opening in it (FC1).
  cashCurrency: string | undefined;
  // The cash is not in the base currency, so the order takes an exchange rate (FC2).
  foreign: boolean;
  // The typed rate; null takes the rate of the day.
  exchangeRate: string | null;
  // Minor units of the base currency: the cash effect at the typed rate (FC3).
  baseAmount: number | null;
  // Minor units of the cash currency.
  balance: number | undefined;
  shortfall: number | null;
  price: string;
  storedPrice: string | undefined;
  held: Position | undefined;
  gross: number | null;
  cashEffect: number | null;
  result: number | null;
  // Income tax plus IOF a sale of a taxed fixed income security withholds, an estimate (A235).
  withheld: number | null;
  ready: boolean;
}

// The state of the trade form: the draft, what the server's reads add to it (price, position,
// accounts of the brokerage) and the write. A correction reads the position and the balance
// without the trade it replaces (A227 IC10).
export function useTradeEntry(
  accountId: string | null,
  brokerageId: string | null = null,
  correction?: TradeCorrection,
  presets: NewTransactionSearch = {},
) {
  const t = useT();
  const api = useApi();
  const fmt = useMoneyFormat();
  const scale = useScale();
  const accounts = useQuery(accountsQuery(api));
  const settings = useQuery(settingsQuery(api));
  const { draft, setDraft, clearStored } = useTradeDraft({
    start: correction?.start,
    brokerageId,
    presets,
  });

  const base = settings.data?.base_currency;
  const sell = draft.side === "sell";

  const { state, instrument, payer, cashCurrency, foreign, exchangeRate } =
    useTradeAccounts({ draft, accountId, accounts: accounts.data, base });

  const heldId = state.held?.id;

  const balanceRead = useQuery({
    ...balanceQuery(api, payer?.id ?? "", draft.date, "booked"),
    enabled: payer !== undefined,
  });
  const prices = useQuery({
    ...pricesQuery(
      api,
      instrument ?? "",
      cashCurrency ?? "",
      draft.date,
      draft.date,
    ),
    enabled: instrument !== null && cashCurrency !== undefined,
  });
  const positions = useQuery(positionsQuery(api, draft.date));
  const lots = useQuery({
    ...accountLotsQuery(
      api,
      heldId ?? "",
      draft.date,
      correction?.transaction.id,
    ),
    enabled: sell && heldId !== undefined,
  });

  const balance = balanceWithout(
    balanceRead.data?.balance.amount,
    correction?.transaction,
    payer?.id,
    draft.date,
  );
  const heldPosition = positions.data?.find(
    (position) =>
      position.account_id === heldId && position.instrument === instrument,
  );
  const held = positionWithout(
    heldPosition,
    correction?.transaction,
    heldId,
    draft.date,
  );
  const quantityScale =
    scale === null || instrument === null ? null : scale(instrument);
  const cashScale =
    scale === null || cashCurrency === undefined ? null : scale(cashCurrency);
  const baseScale = scale === null || base === undefined ? null : scale(base);
  const storedPrice = prices.data?.[0]?.value;
  const figures = tradeFigures({
    draft,
    storedPrice,
    held,
    lots: lots.data,
    quantityScale,
    cashScale,
    baseScale,
    foreign,
    exchangeRate,
  });
  const { gross, heldQuantity } = figures;

  const withholding = useQuery({
    ...accountWithholdingQuery(
      api,
      heldId ?? "",
      draft.date,
      draft.quantity,
      gross ?? 0,
    ),
    enabled:
      correction === undefined &&
      !foreign &&
      sell &&
      heldId !== undefined &&
      gross !== null &&
      draft.quantity > 0 &&
      draft.quantity <= heldQuantity &&
      lots.data?.estimates_withholding === true,
  });

  const withheld =
    withholding.data === undefined
      ? null
      : withholding.data.income_tax.amount + withholding.data.iof.amount;
  const refusal = saleLimit({
    draft,
    held,
    positionsLoaded: positions.data !== undefined,
    quantityScale,
  });
  const exceeds =
    refusal === "exceeds" && held !== undefined && quantityScale !== null;
  const noPosition = refusal === "no-position" ? t("trade.noPosition") : null;
  const limit = exceeds
    ? t("trade.exceedsPosition", {
        quantity: fmt.plain(held.quantity, quantityScale),
      })
    : noPosition;

  const { errors, summary, submit, pending } = useTradeSubmit({
    draft,
    brokerage: state.brokerage,
    instrument,
    payer,
    rate: figures.rate,
    base,
    cashCurrency,
    exchangeRate,
    taxes: figures.taxes,
    limit,
    correction,
    clearStored,
  });

  const view: TradeView = {
    base,
    brokerages: state.brokerages,
    brokerage: state.brokerage,
    instrument,
    heldCodes: sell ? state.holdings.map((account) => account.currency) : null,
    payers: state.payers,
    payer,
    baseCash: state.baseCash,
    cashCurrency,
    foreign,
    exchangeRate,
    baseAmount: figures.baseAmount,
    balance,
    shortfall: shortfall(figures.cashEffect, balance),
    price: figures.byTotal ? (figures.rate ?? "") : figures.price,
    storedPrice,
    held,
    gross,
    cashEffect: figures.cashEffect,
    result: figures.result,
    withheld,
    ready: accounts.data !== undefined && base !== undefined && scale !== null,
  };

  const reset = () => {
    // The next trade keeps the brokerage, the investment, the side and the date.
    setDraft({
      ...emptyTrade(draft.date, state.brokerage?.id ?? null),
      instrument,
      side: draft.side,
      cashAccountId: draft.cashAccountId,
    });
  };

  return {
    draft,
    setDraft,
    errors: limit === null ? errors : { ...errors, quantity: limit },
    summary,
    view,
    submit,
    reset,
    pending,
    discard: clearStored,
  };
}
