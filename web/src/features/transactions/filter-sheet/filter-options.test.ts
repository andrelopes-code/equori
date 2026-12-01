import { describe, expect, it } from "vitest";

import type { components } from "@/api/schema.gen";
import type { CategoryEntry } from "@/features/categories";

import {
  accountGroups,
  activeFilterCount,
  amountSummary,
  matchGroups,
  plainGroups,
  withoutFilters,
} from "@/features/transactions/filter-sheet/filter-options";

type Account = components["schemas"]["Account"];

const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });

describe("accountGroups", () => {
  it("groups by kind, drops closed, system and archived entries", () => {
    const accounts = [
      account("Nubank", { kind: "checking" }),
      account("Poupança", { kind: "savings" }),
      account("Visa", { class: "liability", kind: "credit_card" }),
      account("XP", { kind: "brokerage" }),
      account("Carro", { kind: "property" }),
      account("Fechada", { kind: "checking", closed_on: "2025-01-01" }),
      account("Sistema", { system_role: "opening_balance" }),
    ];
    const categories = [
      category("c1", "Alimentação"),
      category("c2", "Café", { parentId: "c1" }),
      category("c3", "Arquivada", { archived: true }),
      category("c4", "Sem categoria", { uncategorized: true }),
    ];

    const groups = accountGroups(accounts, categories, collator);

    expect(groups.map((g) => g.heading)).toEqual([
      "transactions.filters.group.accounts",
      "transactions.filters.group.cards",
      "transactions.filters.group.investments",
      "transactions.filters.group.other",
      "transactions.filters.group.categories",
    ]);
    expect(groups[0]?.options.map((o) => o.label)).toEqual([
      "Nubank",
      "Poupança",
    ]);
    expect(groups[4]?.options).toEqual([
      { value: "c1", label: "Alimentação" },
      { value: "c2", label: "Café", context: "Alimentação" },
    ]);
  });

  it("leaves an empty group out", () => {
    const groups = accountGroups(
      [account("Nubank", { kind: "checking" })],
      [],
      collator,
    );

    expect(groups.map((g) => g.heading)).toEqual([
      "transactions.filters.group.accounts",
    ]);
  });
});

describe("plainGroups", () => {
  it("returns one sorted group without heading", () => {
    const groups = plainGroups(
      ["viagem", "Água", "casa"].map((label) => ({ value: label, label })),
      new Intl.Collator("pt-BR"),
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]?.heading).toBeNull();
    expect(groups[0]?.options.map((o) => o.label)).toEqual([
      "Água",
      "casa",
      "viagem",
    ]);
  });

  it("returns no group for no option", () => {
    expect(plainGroups([], collator)).toEqual([]);
  });
});

describe("matchGroups", () => {
  const groups = accountGroups(
    [account("Nubank", { kind: "checking" })],
    [category("c1", "Alimentação"), category("c2", "Café", { parentId: "c1" })],
    collator,
  );

  it.each([
    { name: "folds accents and case", query: "cafe", labels: ["Café"] },
    {
      name: "matches the parent name",
      query: "aliment",
      labels: ["Alimentação", "Café"],
    },
  ])("$name", ({ query, labels }) => {
    const result = matchGroups(groups, query);

    expect(result.map((g) => g.heading)).toEqual([
      "transactions.filters.group.categories",
    ]);
    expect(result[0]?.options.map((o) => o.label)).toEqual(labels);
  });

  it("returns no group when nothing matches", () => {
    expect(matchGroups(groups, "zzz")).toEqual([]);
  });

  it("returns the groups as they are for an empty query", () => {
    expect(matchGroups(groups, "  ")).toEqual(groups);
  });
});

describe("activeFilterCount", () => {
  it("counts account, payee, tag and one for the amount", () => {
    expect(
      activeFilterCount({
        account_id: "a",
        tag: "t",
        amount_max: 100,
        q: "x",
        from: "2026-01-01",
      }),
    ).toBe(3);
  });
});

describe("withoutFilters", () => {
  it("clears the four filters and keeps the rest", () => {
    expect(
      withoutFilters({
        account_id: "a",
        payee_id: "p",
        q: "x",
        uncategorized: true,
      }),
    ).toEqual({
      account_id: undefined,
      payee_id: undefined,
      tag: undefined,
      amount_min: undefined,
      amount_max: undefined,
      q: "x",
      uncategorized: true,
    });
  });
});

describe("amountSummary", () => {
  it.each([
    {
      min: 5000,
      max: 120000,
      expected: { kind: "between", min: 5000, max: 120000 },
    },
    { min: 5000, max: undefined, expected: { kind: "atLeast", min: 5000 } },
    { min: undefined, max: 120000, expected: { kind: "atMost", max: 120000 } },
    { min: 5000, max: 5000, expected: { kind: "equal", amount: 5000 } },
    { min: undefined, max: undefined, expected: null },
  ])("($min, $max)", ({ min, max, expected }) => {
    expect(amountSummary(min, max)).toEqual(expected);
  });
});

function account(name: string, over: Partial<Account> = {}): Account {
  return {
    id: name,
    name,
    class: "asset",
    currency: "BRL",
    ...over,
  };
}

function category(
  id: string,
  name: string,
  over: Partial<CategoryEntry> = {},
): CategoryEntry {
  return {
    id,
    name,
    path: name,
    depth: 0,
    class: "expense",
    archived: false,
    uncategorized: false,
    ...over,
  };
}
