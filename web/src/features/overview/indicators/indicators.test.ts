import { describe, expect, it } from "vitest";

import {
  holdsLoan,
  indicatorMonth,
  indicatorSeries,
  lastMonth,
  showsDebt,
} from "@/features/overview/indicators/indicators";
import { formatMonths } from "@/i18n/format";
import { indicatorsFixture } from "@/testing/report-api";

describe("indicators", () => {
  it("reads the last month", () => {
    const report = indicatorsFixture();
    expect(lastMonth(report).month).toBe("2026-10");
  });
  it("reads the savings rate of the month of today from the month before it", () => {
    expect(indicatorMonth("savings_rate", "2026-12", "2026-12-01")).toBe(
      "2026-11",
    );
    expect(indicatorMonth("savings_rate", "2026-01", "2026-01-31")).toBe(
      "2025-12",
    );
    expect(indicatorMonth("savings_rate", "2026-11", "2026-12-01")).toBe(
      "2026-11",
    );
    expect(indicatorMonth("liquidity", "2026-12", "2026-12-01")).toBe(
      "2026-12",
    );
    expect(indicatorMonth("committed_share", "2026-12", "2026-12-01")).toBe(
      "2026-12",
    );
  });
  it("writes liquidity in months with one decimal", () => {
    expect(formatMonths(66915, "en-US")).toBe("6.7");
    expect(formatMonths(66915, "pt-BR")).toBe("6,7");
  });
  it("shows debt only with an open loan or debt payments", () => {
    const zero = { amount: 0, currency: "BRL" };
    const cardsOnly = lastMonth(indicatorsFixture({ debt_service: zero }));

    expect(showsDebt(lastMonth(indicatorsFixture()), false)).toBe(true);
    expect(showsDebt(cardsOnly, true)).toBe(true);
    expect(showsDebt(cardsOnly, false)).toBe(false);
    expect(
      showsDebt(
        lastMonth(indicatorsFixture({ liabilities: zero, debt_service: zero })),
        false,
      ),
    ).toBe(false);
  });
  it("holds a loan only through an open account of kind loan", () => {
    expect(holdsLoan([{ kind: "credit_card" }, { kind: "checking" }])).toBe(
      false,
    );
    expect(holdsLoan([{ kind: "loan", closed_on: "2026-05-31" }])).toBe(false);
    expect(holdsLoan([{ kind: "credit_card" }, { kind: "loan" }])).toBe(true);
  });
  it("draws a series from its first month with a value", () => {
    const report = indicatorsFixture();

    expect(indicatorSeries(report, "savings_rate")).toEqual([
      5000, 5000, 5000, 4300, 4300, 4300, 4300,
    ]);
  });
  it("keeps a gap after the first value", () => {
    const report = indicatorsFixture();
    const months = report.months.map((m, i) =>
      i === 8 ? { ...m, savings_rate: { reason: "no_income" as const } } : m,
    );

    expect(indicatorSeries({ ...report, months }, "savings_rate")).toEqual([
      5000,
      5000,
      5000,
      null,
      4300,
      4300,
      4300,
    ]);
  });
  it("draws nothing with fewer than three values", () => {
    expect(indicatorSeries(indicatorsFixture(), "liquidity")).toEqual([]);
  });
});
