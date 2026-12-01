import type { components } from "@/api/schema.gen";

type Money = components["schemas"]["Money"];

export type Part = "purchases" | "installments" | "charges";

export interface CompositionRow {
  key: string;
  // Each part above zero, in percent of the largest gross of the rows, one decimal.
  segments: { part: Part; share: number }[];
  // The credits, drawn over the end of the bar so the solid rest is the net; undefined without.
  credit: { start: number; share: number } | undefined;
}

const parts: readonly Part[] = ["purchases", "installments", "charges"];

// The bars of the phone's analysis (spec 2026-12-01-phone-statements-design, PS10): one scale for
// every row, the largest gross (purchases, previous installments and charges) at 100.
export function composition(
  rows: readonly ({ key: string; credits: Money } & Record<Part, Money>)[],
): CompositionRow[] {
  const gross = (r: Record<Part, Money>) =>
    parts.reduce((sum, part) => sum + Math.max(0, r[part].amount), 0);
  const top = Math.max(0, ...rows.map(gross));
  const share = (amount: number) =>
    top === 0 ? 0 : Math.round((amount * 1000) / top) / 10;

  return rows.map((r) => {
    const total = gross(r);
    const credit = Math.min(total, Math.max(0, -r.credits.amount));

    return {
      key: r.key,
      segments: parts
        .filter((part) => r[part].amount > 0)
        .map((part) => ({ part, share: share(r[part].amount) })),
      credit:
        credit === 0
          ? undefined
          : { start: share(total - credit), share: share(credit) },
    };
  });
}
