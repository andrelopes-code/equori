import { describe, expect, it } from "vitest";

import type { Statement } from "@/features/cards/model/statement-groups";
import { statementLine } from "@/features/cards/statements-tab/statement-line";
import { catalogEn } from "@/i18n/catalog.en";
import type { MessageKey } from "@/i18n/catalog.en";

// Spec 2026-12-01-phone-statements-design, PS2 and PS6.
describe("statementLine", () => {
  it.each(cases)("$name", ({ statement, left, expected }) => {
    expect(
      statementLine(statement, { t, locale: "en-US", money, left }),
    ).toEqual(expected);
  });
});

const cases = [
  {
    name: "says since when an overdue statement is due, in danger",
    statement: statement("overdue"),
    left: undefined,
    expected: { text: "Overdue since 11/10", tone: "danger" },
  },
  {
    name: "gives a closed statement its due date, in warning",
    statement: statement("closed"),
    left: undefined,
    expected: { text: "Closed · due 11/10", tone: "warning" },
  },
  {
    name: "says what a partly paid statement still owes, in warning",
    statement: statement("partially_paid", { unpaid: 31240 }),
    left: undefined,
    expected: { text: "Partly paid · 312.40 left", tone: "warning" },
  },
  {
    name: "writes the open statement's closing as days when its cycle is drawn",
    statement: statement("open"),
    left: 4,
    expected: { text: "Closes in 4 days · due 11/10", tone: undefined },
  },
  {
    name: "writes the open statement's closing date otherwise",
    statement: statement("open"),
    left: undefined,
    expected: { text: "Closes 11/03 · due 11/10", tone: undefined },
  },
  {
    name: "warns when the institution reports another amount",
    statement: statement("paid", { difference: 8856 }),
    left: undefined,
    expected: { text: "The institution says 88.56 more", tone: "warning" },
  },
  {
    name: "says nothing for a paid statement the institution agrees with",
    statement: statement("paid"),
    left: undefined,
    expected: undefined,
  },
];

function t(key: MessageKey, vars?: Record<string, string | number>): string {
  return Object.entries(vars ?? {}).reduce(
    (text, [name, value]) => text.replace(`{${name}}`, String(value)),
    catalogEn[key],
  );
}

function money(m: { amount: number }): string {
  return (m.amount / 100).toFixed(2);
}

function statement(
  status: Statement["status"],
  { unpaid = 0, difference }: { unpaid?: number; difference?: number } = {},
): Statement {
  const zero = { amount: 0, currency: "BRL" };
  return {
    id: "s",
    account_id: "card",
    reference: "2026-11",
    closing_date: "2026-11-03",
    due_date: "2026-11-10",
    opening: zero,
    charges: zero,
    credits: zero,
    amount_due: zero,
    payments: zero,
    unpaid: { amount: unpaid, currency: "BRL" },
    settled: zero,
    prior_credits: zero,
    early_payments: zero,
    billed_amount: zero,
    open_amount: zero,
    status,
    reconciled: false,
    ...(difference === undefined
      ? {}
      : { amount_difference: { amount: difference, currency: "BRL" } }),
  };
}
