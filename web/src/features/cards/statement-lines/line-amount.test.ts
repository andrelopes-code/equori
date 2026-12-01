import { describe, expect, it } from "vitest";

import { lineAmount } from "@/features/cards/statement-lines/line-amount";
import type { StatementLine } from "@/features/cards/model/statement-groups";

function line(role: StatementLine["card_role"], amount: number): StatementLine {
  return {
    transaction_id: "tx",
    date: "2026-10-01",
    description: "line",
    card_role: role,
    amount: { amount, currency: "BRL" },
    provisional: false,
    counter_account_ids: [],
  };
}

describe("lineAmount", () => {
  it.each([
    ["S09 annual fee", line("charge", -4000), 4000, "out"],
    ["S12 cashback", line("credit", 1230), -1230, "in"],
    ["payment", line("payment", 150000), -150000, "in"],
  ] as const)("%s", (_name, input, amount, direction) => {
    expect(lineAmount(input)).toEqual({
      money: { amount, currency: "BRL" },
      direction,
    });
  });
});
