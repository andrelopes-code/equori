import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import type { CategoryEntry } from "@/features/categories";
import type {
  TransactionSearch,
  TransactionSearchDraft,
} from "@/features/transactions/model/search";
import { fakeApi, json } from "@/testing/fake-api";
import { renderWithProviders } from "@/testing/render-app";
import {
  accounts,
  checkingID,
  foodID,
  payeeID,
  sharedRoutes,
} from "@/testing/transaction-api";

import { PhoneFilters } from "@/features/transactions/filter-sheet/phone-filters";

const ready = { pending: false, failed: false, retry: () => undefined };
const lists = { accounts: ready, payees: ready, tags: ready };

const categories: CategoryEntry[] = [
  {
    id: foodID,
    name: "Mercado",
    path: "Mercado",
    depth: 0,
    class: "expense",
    archived: false,
    uncategorized: false,
  },
];

describe("PhoneFilters", () => {
  it("opens the sheet with the four rows", async () => {
    const user = userEvent.setup();
    await renderFilters({});

    await user.click(screen.getByRole("button", { name: "Filters" }));

    const sheet = await screen.findByRole("dialog", { name: "Filters" });
    for (const name of [
      "Account or category All",
      "Payee All",
      "Tag All",
      "Amount Any",
    ]) {
      expect(
        await within(sheet).findByRole("button", { name }),
      ).toBeInTheDocument();
    }
  });

  it("keeps the sheet on screen, closed, while it leaves", async () => {
    const user = userEvent.setup();
    await renderFilters({});

    await user.click(screen.getByRole("button", { name: "Filters" }));
    await screen.findByRole("dialog", { name: "Filters" });
    await user.keyboard("{Escape}");

    const drawer = document.querySelector('[data-ui="drawer"]');
    expect(drawer).not.toBeNull();
    expect(drawer).not.toHaveAttribute("data-open");
  });

  it("picks an account without focusing the search", async () => {
    const user = userEvent.setup();
    await renderFilters({});

    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.click(
      await screen.findByRole("button", { name: "Account or category All" }),
    );

    const search = await screen.findByRole("searchbox", {
      name: "Search accounts or categories",
    });
    expect(document.activeElement).not.toBe(search);
    // The drawer's own footer button closes only the list, so it names the way back.
    // Review on Slotted issue #258: the second button is the bottom drawer's automatic footer; the
    // count changes if the unified sheet changes that footer.
    expect(
      screen.getAllByRole("button", { name: "Back to filters" }),
    ).toHaveLength(2);

    await user.click(screen.getByRole("radio", { name: "Itau" }));

    expect(searchState().account_id).toBe(checkingID);
    expect(
      await screen.findByRole("button", { name: "Account or category Itau" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Filters (1)", hidden: true }),
    ).toBeInTheDocument();
  });

  it("picks a payee", async () => {
    const user = userEvent.setup();
    await renderFilters({});

    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.click(await screen.findByRole("button", { name: "Payee All" }));
    await user.click(await screen.findByRole("radio", { name: "Padaria" }));

    expect(searchState().payee_id).toBe(payeeID);
  });

  it("clears every filter and keeps the search text", async () => {
    const user = userEvent.setup();
    await renderFilters({ account_id: checkingID, tag: "food", q: "pão" });

    await user.click(screen.getByRole("button", { name: "Filters (2)" }));
    await user.click(await screen.findByRole("button", { name: "Clear" }));

    expect(searchState()).toEqual({ q: "pão" });
  });

  it("applies and removes an amount", async () => {
    const user = userEvent.setup();
    await renderFilters({});

    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.click(await screen.findByRole("button", { name: "Amount Any" }));
    await user.type(await screen.findByLabelText("From"), "5000");
    await user.click(screen.getByRole("button", { name: "Apply amount" }));

    expect(searchState().amount_min).toBe(5000);
    expect(
      await screen.findByRole("button", { name: /^Amount From R\$\s?50\.00$/ }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Amount From/ }));
    await user.click(await screen.findByRole("button", { name: "Remove" }));

    expect(searchState().amount_min).toBeUndefined();
  });

  it("refuses a To below From", async () => {
    const user = userEvent.setup();
    await renderFilters({});

    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.click(await screen.findByRole("button", { name: "Amount Any" }));
    await user.type(await screen.findByLabelText("From"), "5000");
    await user.type(screen.getByLabelText("To"), "1000");

    expect(screen.getByText("Below the starting amount")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply amount" })).toBeDisabled();
  });

  it("draws no chip on the page", async () => {
    await renderFilters({ tag: "food" });

    expect(
      screen.getByRole("button", { name: "Filters (1)" }),
    ).toBeInTheDocument();
    expect(document.querySelector('[data-ui="filter-bar"]')).toBeNull();
  });

  it("says when nothing matches", async () => {
    const user = userEvent.setup();
    await renderFilters({});

    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.click(await screen.findByRole("button", { name: "Payee All" }));
    await user.type(
      await screen.findByRole("searchbox", { name: "Search payees" }),
      "zz",
    );

    expect(screen.getByText("No payee matches “zz”.")).toBeInTheDocument();
  });
});

function Harness({ initial }: { initial: TransactionSearch }) {
  const [search, setSearch] = useState(initial);

  return (
    <>
      <PhoneFilters
        search={search}
        onSearchChange={(next: TransactionSearchDraft) => {
          setSearch(
            Object.fromEntries(
              Object.entries(next).filter(([, value]) => value !== undefined),
            ),
          );
        }}
        accounts={accounts as never}
        categories={categories}
        payees={[{ id: payeeID, name: "Padaria" }]}
        tags={["food"]}
        lists={lists}
      />

      <output data-testid="search">{JSON.stringify(search)}</output>
    </>
  );
}

async function renderFilters(initial: TransactionSearch) {
  renderWithProviders(<Harness initial={initial} />, {
    fetch: fakeApi({
      ...sharedRoutes,
      "GET /api/v1/settings": () => json(200, { base_currency: "BRL" }),
    }),
  });
  await screen.findByTestId("search");
}

function searchState(): TransactionSearch {
  return JSON.parse(
    screen.getByTestId("search").textContent,
  ) as TransactionSearch;
}
