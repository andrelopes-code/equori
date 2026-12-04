import type { components } from "@/api/schema.gen";
import { parseRate } from "@/features/instruments";
import {
  cashEffect,
  estimatedResult,
  grossOf,
  soldCost,
} from "@/features/transactions/entry-model/trade-math";
import { tradeBaseAmount } from "@/features/transactions/trade-entry/base-amount";
import type { TradeDraft } from "@/features/transactions/trade-entry/trade-draft";
import { unitPriceOfTotal } from "@/features/transactions/trade-entry/unit-price-of-total";

type Position = components["schemas"]["Position"];
type Costing = Parameters<typeof soldCost>[0];

export interface TradeFiguresInput {
  draft: TradeDraft;
  // The price stored for the date stands in until a price is typed.
  storedPrice: string | undefined;
  held: Position | undefined;
  // How the server removes cost on a sale; undefined until it answers (A234).
  lots: Costing | undefined;
  quantityScale: number | null;
  cashScale: number | null;
  baseScale: number | null;
  foreign: boolean;
  exchangeRate: string | null;
}

// Minor units of the cash currency, except baseAmount, in the base currency (FC3).
export interface TradeFigures {
  price: string;
  byTotal: boolean;
  rate: string | null;
  gross: number | null;
  taxes: number;
  heldQuantity: number;
  cost: number | null;
  cashEffect: number | null;
  baseAmount: number | null;
  result: number | null;
}

// The preview of A68 and A234; the server stays the source of what is stored.
export function tradeFigures(input: TradeFiguresInput): TradeFigures {
  const { draft, quantityScale, cashScale } = input;

  const price = draft.unitPrice ?? input.storedPrice ?? "";
  const byTotal = draft.priceBasis === "total";
  const rate =
    byTotal && cashScale !== null && quantityScale !== null
      ? unitPriceOfTotal(draft.total, cashScale, draft.quantity, quantityScale)
      : parseRate(price);
  const gross =
    rate !== null &&
    draft.quantity > 0 &&
    quantityScale !== null &&
    cashScale !== null
      ? grossOf(draft.quantity, quantityScale, rate, cashScale)
      : null;
  const taxes = draft.side === "sell" ? draft.taxes : 0;
  const heldQuantity = input.held?.quantity.amount ?? 0;
  const cost = soldCostOf(input, gross, heldQuantity);

  return {
    price,
    byTotal,
    rate,
    gross,
    taxes,
    heldQuantity,
    cost,
    cashEffect: cashMoved(draft, gross, taxes),
    baseAmount: baseAmountOf(input, gross, taxes),
    result:
      gross === null || cost === null
        ? null
        : estimatedResult(gross, draft.fees, cost),
  };
}

// The server removes cost by lot or at the average by account (A234): the preview follows its
// answer and shows no cost before it arrives.
function soldCostOf(
  { draft, held, lots }: TradeFiguresInput,
  gross: number | null,
  heldQuantity: number,
): number | null {
  const estimable =
    gross !== null &&
    draft.side === "sell" &&
    held !== undefined &&
    draft.quantity <= heldQuantity &&
    lots !== undefined;

  if (!estimable) {
    return null;
  }

  return soldCost(lots, held.cost_basis.amount, draft.quantity, heldQuantity);
}

// A write-off and an opening move no cash.
function cashMoved(
  draft: TradeDraft,
  gross: number | null,
  taxes: number,
): number | null {
  if (
    gross === null ||
    draft.side === "write_off" ||
    draft.side === "opening"
  ) {
    return null;
  }

  return cashEffect(draft.side, gross, draft.fees, taxes);
}

function baseAmountOf(
  { draft, foreign, exchangeRate, cashScale, baseScale }: TradeFiguresInput,
  gross: number | null,
  taxes: number,
): number | null {
  const convertible =
    foreign &&
    exchangeRate !== null &&
    gross !== null &&
    cashScale !== null &&
    baseScale !== null;

  // A write-off moves no cash to convert.
  if (!convertible || draft.side === "write_off") {
    return null;
  }

  const parts = { gross, fees: draft.fees, taxes };

  return tradeBaseAmount(draft.side, parts, cashScale, exchangeRate, baseScale);
}
