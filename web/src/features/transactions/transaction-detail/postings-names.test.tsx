import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { components } from "@/api/schema.gen";
import { PostingsList } from "@/features/transactions/transaction-detail/postings-list";
import { PostingsTable } from "@/features/transactions/transaction-detail/postings-table";
import { catalogEn } from "@/i18n/catalog.en";
import { fakeApi } from "@/testing/fake-api";
import { renderWithRouter } from "@/testing/render-app";

type Account = components["schemas"]["Account"];
type Posting = components["schemas"]["Posting"];

// The server stores the name of a system account in English; the screen says it in the reader's
// language.
describe.each([
  { name: "PostingsTable", Component: PostingsTable },
  { name: "PostingsList", Component: PostingsList },
])("$name", ({ Component }) => {
  it("names a system account by its role and another by its own name", () => {
    renderWithRouter(
      <Component postings={postings} accounts={accounts} scale={() => 2} />,
      { path: "/transactions", fetch: fakeApi({}) },
    );

    expect(
      screen.getByText(catalogEn["system.adjustments"]),
    ).toBeInTheDocument();
    expect(screen.queryByText("Stored name")).toBeNull();
    expect(screen.getByText("Income to recognize")).toBeInTheDocument();
  });
});

const accounts = new Map<string, Account>(
  [
    { ...equity("a1", "Stored name"), system_role: "adjustments" },
    equity("a2", "Income to recognize"),
  ].map((account) => [account.id, account]),
);

const postings: Posting[] = [
  posting("p1", "a1", -500),
  posting("p2", "a2", 500),
];

function equity(id: string, name: string): Account {
  return {
    id,
    name,
    class: "equity",
    currency: "BRL",
    opened_on: "2026-01-01",
    yield_mode: "none",
  };
}

function posting(id: string, accountId: string, amount: number): Posting {
  return {
    id,
    account_id: accountId,
    amount: { amount, currency: "BRL" },
    weight: { amount, currency: "BRL" },
    status: "cleared",
  };
}
