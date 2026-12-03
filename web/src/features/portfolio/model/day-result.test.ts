import { describe, expect, it } from "vitest";

import { withDayResults } from "@/features/portfolio/model/day-result";
import type { Holding } from "@/features/portfolio/model/portfolio-holdings";

const row = (key: string, total: number | undefined, value?: number) =>
  ({
    key,
    kind: key.startsWith("cash") ? "cash" : "position",
    total,
    value,
  }) as Holding;

describe("withDayResults", () => {
  it("states the change of the total result since the day before", () => {
    const rows = withDayResults([row("a", 1500)], [row("a", 1200)]);

    expect(rows.map((r) => r.day)).toEqual([300]);
  });

  it("states the result of the day in basis points of the value the day before", () => {
    const rows = withDayResults([row("a", 1500)], [row("a", 1200, 40000)]);

    expect(rows.map((r) => r.dayBp)).toEqual([75]);
  });

  it("states no percent without a value the day before", () => {
    const bought = withDayResults([row("a", -40)], []);
    const unpriced = withDayResults([row("a", 1500)], [row("a", 1200, 0)]);

    expect([bought[0]?.dayBp, unpriced[0]?.dayBp]).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("counts a position bought on the date from zero", () => {
    const rows = withDayResults([row("a", -40)], []);

    expect(rows.map((r) => r.day)).toEqual([-40]);
  });

  it("states none without a total, for cash or before the day before loads", () => {
    const rows = [row("a", undefined), row("cash-x", undefined)];

    expect(withDayResults(rows, []).map((r) => r.day)).toEqual([
      undefined,
      undefined,
    ]);
    expect(withDayResults([row("a", 10)], undefined)[0]?.day).toBeUndefined();
  });

  it("states none when the day before has a row without a total", () => {
    const rows = withDayResults([row("a", 10)], [row("a", undefined)]);

    expect(rows[0]?.day).toBeUndefined();
  });
});
