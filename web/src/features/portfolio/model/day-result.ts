import type { Holding } from "@/features/portfolio/model/portfolio-holdings";

// The result of the date: the total result of each row less its total on the day before. A position
// absent the day before was bought on the date and counts from zero; previous is undefined while the
// day before loads, and then no row states one. The percent is over the value of the day before, so a
// position bought on the date states none.
// shortcut: a position sold whole on the date has no row, so its result of the day is not shown;
// add a row for it if the owner asks for the day of a full sale.
export function withDayResults(
  rows: readonly Holding[],
  previous: readonly Holding[] | undefined,
): Holding[] {
  if (previous === undefined) return [...rows];

  const before = new Map(previous.map((h) => [h.key, h]));

  return rows.map((h) => {
    const prior = before.get(h.key);
    const base = prior === undefined ? 0 : prior.total;

    if (h.total === undefined || base === undefined) return h;

    const day = h.total - base;
    const priorValue = prior?.value ?? 0;

    return priorValue > 0
      ? { ...h, day, dayBp: Math.round((day * 10000) / priorValue) }
      : { ...h, day };
  });
}
