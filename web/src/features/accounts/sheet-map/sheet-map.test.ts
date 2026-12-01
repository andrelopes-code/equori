import { describe, expect, it } from "vitest";

import type { components } from "@/api/schema.gen";
import type { SheetRow } from "@/features/accounts/balance-sheet/balance-sheet";
import {
  limitUsage,
  splitShares,
} from "@/features/accounts/sheet-map/sheet-map";

type Account = components["schemas"]["Account"];

// Spec 2026-12-01-phone-accounts-design, PA4 and PA5.
describe("splitShares", () => {
  it("divides a parent among its direct sub-accounts, in their colours", () => {
    const parent = row("itau", 2061884, { children: 2 });
    const rows = [
      parent,
      row("savings", 1252723, { parent: "itau", color: 3 }),
      row("checking", 809161, { parent: "itau", color: 5 }),
      row("other", 50000),
    ];

    expect(splitShares(parent, rows)).toEqual([
      { id: "savings", share: 60.8, color: 3 },
      { id: "checking", share: 39.2, color: 5 },
    ]);
  });

  it("draws what the money sub-accounts leave of the parent as one part in the group's colour", () => {
    const parent = row("xp", 15921174, { children: 2 });
    const rows = [
      parent,
      row("cash", 158897, { parent: "xp", color: 4 }),
      row("bond", 900000, { parent: "xp", position: true }),
      row("overdraft", -5000, { parent: "xp" }),
    ];

    expect(splitShares(parent, rows)).toEqual([
      { id: "cash", share: 1, color: 4 },
      { id: "xp:rest", share: 99, color: undefined },
    ]);
  });

  it("draws no split of a single part", () => {
    const parent = row("nubank", 84407, { children: 1 });
    const rows = [
      parent,
      row("checking", 84407, { parent: "nubank", color: 1 }),
    ];

    expect(splitShares(parent, rows)).toEqual([]);
  });
});

describe("limitUsage", () => {
  it.each([
    { limit: 2400000, available: 2032988, expected: 15.3 },
    { limit: 2400000, available: -120000, expected: 100 },
    { limit: 2400000, available: 2400000, expected: 0 },
  ])(
    "uses $expected% of a limit of $limit with $available free",
    ({ limit, available, expected }) => {
      expect(limitUsage(card(limit, available))).toBe(expected);
    },
  );

  it("has no usage without a limit", () => {
    expect(limitUsage({ ...card(0, 0), card: {} })).toBeUndefined();
  });
});

function row(
  id: string,
  amount: number,
  {
    parent,
    children = 0,
    color,
    position = false,
  }: {
    parent?: string;
    children?: number;
    color?: number;
    position?: boolean;
  } = {},
): SheetRow {
  const money = { amount, currency: "BRL" };
  return {
    account: { ...account(id), ...(color === undefined ? {} : { color }) },
    balance: money,
    subtree: money,
    depth: parent === undefined ? 0 : 1,
    hasChildren: children > 0,
    ...(parent === undefined ? {} : { parentId: parent }),
    childCount: children,
    position,
  };
}

function card(limit: number, available: number): Account {
  return {
    ...account("card"),
    kind: "credit_card",
    class: "liability",
    card: {
      credit_limit: { amount: limit, currency: "BRL" },
      available_limit: { amount: available, currency: "BRL" },
    },
  };
}

function account(id: string): Account {
  return {
    id,
    name: id,
    class: "asset",
    kind: "checking",
    currency: "BRL",
    opened_on: "2026-01-01",
    yield_mode: "none",
    excluded_from_liquidity: false,
  };
}
