import type { components } from "@/api/schema.gen";
import type { TFunction } from "@/i18n/i18n-provider";

type Money = components["schemas"]["Money"];
type OpenDifference = components["schemas"]["OpenDifference"];

// The status word of a recorded balance that waits: the amount it differs by, or that it matches
// and is only to be reconciled, as after an unlock.
export function openDifferenceTag(
  open: Pick<OpenDifference, "difference">,
  money: (value: Money) => string,
  t: TFunction,
): string {
  return open.difference.amount === 0
    ? t("reconciliation.tag.matches")
    : t("reconciliation.tag.open", { amount: money(open.difference) });
}
