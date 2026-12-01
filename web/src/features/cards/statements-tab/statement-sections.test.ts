import { describe, expect, it } from "vitest";

import type { Statement } from "@/features/cards/model/statement-groups";
import { statementSections } from "@/features/cards/statements-tab/statement-sections";

// Spec 2026-12-01-phone-statements-design, PS1 to PS6.
describe("statementSections", () => {
  it("leads with the open statement and its cycle when nothing asks for action (PS2, PS3)", () => {
    const sections = statementSections(
      [
        statement("2026-10", "paid", { due: 300000 }),
        statement("2026-11", "paid", { due: 150000 }),
        statement("2026-12", "open", { open: 209932 }),
        statement("2027-01", "open", { open: 26180 }),
      ],
      "2026-12-01",
    );

    expect(sections.lead?.reference).toBe("2026-12");
    expect(sections.rows).toEqual([]);
    // From 2026-11-05 to 2026-12-05: 26 of 30 days gone, 4 left.
    expect(sections.cycle).toEqual({ share: 86.7, left: 4 });
    expect(sections.upcoming.map((s) => s.reference)).toEqual(["2027-01"]);
  });

  it("orders the statements that ask for action, overdue first (PS1, PS4)", () => {
    const sections = statementSections(
      [
        statement("2026-08", "partially_paid", { unpaid: 31240 }),
        statement("2026-09", "closed", { unpaid: 10000 }),
        statement("2026-10", "overdue", { unpaid: 156782 }),
        statement("2026-11", "overdue", { unpaid: 5000 }),
        statement("2026-12", "open", { open: 209932 }),
      ],
      "2026-12-01",
    );

    expect(sections.lead?.reference).toBe("2026-10");
    expect(sections.rows.map((s) => s.reference)).toEqual([
      "2026-11",
      "2026-09",
      "2026-08",
      "2026-12",
    ]);
    expect(sections.cycle).toBeUndefined();
    expect(sections.past).toEqual([]);
  });

  it("leaves a closed statement with nothing unpaid in the history (PS1)", () => {
    const sections = statementSections(
      [
        statement("2026-11", "closed", { due: 100000 }),
        statement("2026-12", "open", { open: 1 }),
      ],
      "2026-12-01",
    );

    expect(sections.lead?.reference).toBe("2026-12");
    expect(sections.past.map((p) => p.statement.reference)).toEqual([
      "2026-11",
    ]);
  });

  it("writes each paid amount as a share of the largest, newest first (PS6)", () => {
    const sections = statementSections(
      [
        statement("2026-09", "paid", { due: 450099 }),
        statement("2026-10", "financed", { due: 175149 }),
        statement("2026-11", "paid", { due: 0 }),
        statement("2026-12", "open", { open: 1 }),
      ],
      "2026-12-01",
    );

    expect(sections.past.map((p) => [p.statement.reference, p.share])).toEqual([
      ["2026-11", 0],
      ["2026-10", 38.9],
      ["2026-09", 100],
    ]);
  });

  it("draws no cycle without a statement before the open one (PS3)", () => {
    const sections = statementSections(
      [statement("2026-12", "open", { open: 1 })],
      "2026-12-01",
    );

    expect(sections.lead?.reference).toBe("2026-12");
    expect(sections.cycle).toBeUndefined();
  });

  it("has no lead without statements", () => {
    const sections = statementSections([], "2026-12-01");

    expect(sections).toEqual({
      lead: undefined,
      cycle: undefined,
      rows: [],
      upcoming: [],
      past: [],
    });
  });
});

function statement(
  reference: string,
  status: Statement["status"],
  amounts: { due?: number; unpaid?: number; open?: number },
): Statement {
  const money = (amount = 0) => ({ amount, currency: "BRL" });
  return {
    id: `id-${reference}`,
    account_id: "card",
    reference,
    closing_date: `${reference}-05`,
    due_date: `${reference}-12`,
    opening: money(),
    charges: money(),
    credits: money(),
    amount_due: money(amounts.due ?? amounts.unpaid),
    payments: money(),
    unpaid: money(amounts.unpaid),
    settled: money(),
    prior_credits: money(),
    early_payments: money(),
    billed_amount: money(),
    open_amount: money(amounts.open),
    status,
    reconciled: false,
  };
}
