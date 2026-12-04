import type { components } from "@/api/schema.gen";
import type { TradeDraft } from "@/features/transactions/trade-entry/trade-draft";

type Position = components["schemas"]["Position"];

export type SaleRefusal = "no-position" | "exceeds" | null;

interface SaleLimitInput {
  draft: TradeDraft;
  held: Position | undefined;
  positionsLoaded: boolean;
  quantityScale: number | null;
}

// A sale is limited to the position of the date; before the position loads nothing is refused.
export function saleLimit({
  draft,
  held,
  positionsLoaded,
  quantityScale,
}: SaleLimitInput): SaleRefusal {
  const heldQuantity = held?.quantity.amount ?? 0;

  const refused =
    draft.side === "sell" &&
    draft.quantity > 0 &&
    quantityScale !== null &&
    positionsLoaded &&
    draft.quantity > heldQuantity;

  if (!refused) {
    return null;
  }

  return held === undefined ? "no-position" : "exceeds";
}
