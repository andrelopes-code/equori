import type { components } from "@/api/schema.gen";
import type { TFunction } from "@/i18n/i18n-provider";

type StalePrice = components["schemas"]["ReturnStalePrice"];

// RR7: the note that marks a return approximate, naming each asset whose quote was more than 7
// days old on a date the return valued; absent without one.
export function staleNote(
  stale: StalePrice[],
  t: TFunction,
  tag: string,
): string | undefined {
  if (stale.length === 0) return undefined;

  const assets = new Intl.ListFormat(tag, { type: "conjunction" }).format(
    stale.map((s) => s.instrument),
  );
  const key =
    stale.length === 1
      ? "portfolio.stalePrices.noteOne"
      : "portfolio.stalePrices.noteOther";

  return t(key, { assets });
}
