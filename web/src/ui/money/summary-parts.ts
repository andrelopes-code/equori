import type { MoneySegment } from "@/i18n/format";

export interface SummaryPart {
  // The symbol, the minor digits and a compact suffix draw smaller than the whole units.
  unit: boolean;
  text: string;
}

// The runs of a summary amount as a figure draws them. The sign belongs to the quantity, not to the
// unit: it is written against the digits at their size, after the symbol, where a sign before the
// small symbol would stand alone at the figure's size. `plus` writes a leading plus.
export function summaryParts(
  segments: readonly MoneySegment[],
  plus: boolean,
): SummaryPart[] {
  const sign =
    segments.find((segment) => segment.kind === "sign")?.text ??
    (plus ? "+" : "");

  return segments
    .filter((segment) => segment.kind !== "sign")
    .map((segment) => ({
      unit:
        segment.kind === "symbol" ||
        segment.kind === "fraction" ||
        segment.kind === "compact",
      text: segment.kind === "integer" ? sign + segment.text : segment.text,
    }));
}
