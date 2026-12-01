import type { AmountSummary } from "@/features/transactions/filter-sheet/filter-options";
import type { TFunction } from "@/i18n/i18n-provider";

// The words of the Amount row; `money` writes one bound through the money format.
export function amountLabel(
  summary: AmountSummary,
  money: (amount: number) => string,
  t: TFunction,
): string {
  if (summary === null) return t("transactions.filters.anyAmount");
  if (summary.kind === "equal") return money(summary.amount);
  if (summary.kind === "atLeast") {
    return t("transactions.filters.amountAtLeast", { min: money(summary.min) });
  }
  if (summary.kind === "atMost") {
    return t("transactions.filters.amountAtMost", { max: money(summary.max) });
  }

  return t("transactions.filters.amountBetween", {
    min: money(summary.min),
    max: money(summary.max),
  });
}
