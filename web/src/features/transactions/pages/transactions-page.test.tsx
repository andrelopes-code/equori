import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import { fakeApi, json, problem } from "@/testing/fake-api";
import { regionObserver } from "@/testing/region-observer";
import { renderApp } from "@/testing/render-app";
import {
  accounts,
  checkingID,
  foodID,
  payeeID,
  sharedRoutes,
  transactionFixture,
} from "@/testing/transaction-api";

// Records the rows whose title cell renders, so a test can tell one row's render from all.
const titles = vi.hoisted(() => ({ rendered: new Set<string>() }));
vi.mock(
  "@/features/transactions/transactions-grid/title-cell",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/features/transactions/transactions-grid/title-cell")
      >();
    return {
      TitleCell: (props: Parameters<typeof actual.TitleCell>[0]) => {
        titles.rendered.add(props.row.title);
        return actual.TitleCell(props);
      },
    };
  },
);

const uncategorizedID = "99999999-9999-4999-8999-999999999999";
const secondID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const thirdID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const allAccounts = [
  ...accounts,
  {
    id: uncategorizedID,
    name: "Uncategorized expense",
    class: "expense",
    currency: "BRL",
    system_role: "uncategorized_expense",
  },
];

const money = (amount: number) => ({ amount, currency: "BRL" });

function posting(id: string, account: string, amount: number) {
  return {
    id,
    account_id: account,
    amount: money(amount),
    weight: money(amount),
    status: "cleared",
  };
}

const groceries = transactionFixture();
const uncategorized = transactionFixture({
  id: secondID,
  description: "PIX RECEBIDO",
  payee_id: undefined,
  tags: [],
  postings: [
    posting("p3", checkingID, 50000),
    posting("p4", uncategorizedID, -50000),
  ],
});
const older = transactionFixture({
  id: thirdID,
  date: "2025-12-30",
  description: "Year end",
  payee_id: undefined,
  tags: [],
});

interface Seen {
  queries: URLSearchParams[];
}

function api(
  seen: Seen,
  answer: (query: URLSearchParams) => Response | Promise<Response> = (query) =>
    query.get("cursor") === "page-2"
      ? json(200, { items: [older] })
      : json(200, { items: [groceries, uncategorized], next_cursor: "page-2" }),
  extra: Parameters<typeof fakeApi>[0] = {},
) {
  return fakeApi({
    ...sharedRoutes,
    ...extra,
    "GET /api/v1/accounts": () => json(200, { items: allAccounts }),
    "GET /api/v1/payees": () =>
      json(200, { items: [{ id: payeeID, name: "Padaria" }] }),
    "GET /api/v1/tags": () => json(200, { items: ["food"] }),
    "GET /api/v1/transactions": (req) => {
      const query = new URL(req.url).searchParams;
      // The shell's badge asks for one page of 200 uncategorized transactions.
      if (query.get("limit") === "200") {
        return json(200, { items: [uncategorized] });
      }
      seen.queries.push(query);
      return answer(query);
    },
  });
}

function rowOf(text: string): HTMLElement {
  const row = screen.getByText(text).closest('[role="row"]');
  if (!(row instanceof HTMLElement)) throw new Error(`no row for ${text}`);
  return row;
}

beforeEach(() => {
  localStorage.clear();
});

describe("TransactionsPage", () => {
  // Owner review 2026-10-21, item 8: rows are grouped by day; the description and the
  // accounts share the line under the payee.
  it("lists every cursor page with payee, category, account and amount", async () => {
    const seen: Seen = { queries: [] };
    await renderApp("/transactions", { fetch: api(seen), today: "2026-10-17" });
    await screen.findByText("Year end");
    const first = rowOf("Padaria");
    expect(within(first).getByText("Weekly shop · Itau")).toBeInTheDocument();
    expect(within(first).getByText("Mercado")).toBeInTheDocument();
    expect(within(first).getByText("−R$120.00")).toBeInTheDocument();
    expect(screen.getByText("Sat, Oct 10")).toBeInTheDocument();
    expect(
      within(first).getByRole("checkbox", { name: "Select Padaria" }),
    ).toBeInTheDocument();
    const second = rowOf("PIX RECEBIDO");
    expect(
      within(second).getByRole("button", {
        name: catalogEn["transactions.categorize"],
      }),
    ).toBeInTheDocument();
    expect(within(second).getByText("R$500.00")).toBeInTheDocument();
    // A day of another year carries its year.
    expect(screen.queryByText(/Dec 30/)).toBeNull();
    expect(seen.queries.map((q) => q.get("cursor"))).toEqual([null, "page-2"]);
  });

  // The server returns rows by date, so a header that sorts would only reorder the loaded pages.
  it("leaves a column header that is clicked unsorted", async () => {
    await renderApp("/transactions", {
      fetch: api({ queries: [] }),
      today: "2026-10-17",
    });
    await screen.findByText("Padaria");
    const header = screen.getByRole("columnheader", {
      name: new RegExp(catalogEn["transactions.column.description"]),
    });

    await userEvent.click(header);

    expect(header).not.toHaveAttribute("aria-sort");
  });

  // Owner review 2026-10-22: selecting a row rendered every row again, which took seconds on a
  // phone holding a few hundred. A selection renders the row it changed and no other.
  it("renders only the selected row when the selection changes", async () => {
    await renderApp("/transactions", {
      fetch: api({ queries: [] }),
      today: "2026-10-17",
    });
    await screen.findByText("Year end");
    titles.rendered.clear();
    await userEvent.click(
      within(rowOf("Padaria")).getByRole("checkbox", {
        name: "Select Padaria",
      }),
    );
    expect([...titles.rendered]).toEqual(["Padaria"]);
  });

  // Owner request 2026-10-22: a splitter between the list and the pane sets how wide each is.
  it("resizes the list and the pane with the splitter beside them", async () => {
    await renderApp(`/transactions?selected=${String(groceries.id)}`, {
      width: 1280,
      fetch: api({ queries: [] }),
      today: "2026-10-17",
    });
    const bar = await screen.findByRole("separator", {
      name: catalogEn["transactions.paneResize"],
    });
    expect(bar).toHaveAttribute("aria-valuenow", "66");
    bar.focus();
    // jsdom lays nothing out; the bar measures its container, so the container is 1000 px wide.
    const measure = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, 0, 1000, 600));
    try {
      await userEvent.keyboard("{ArrowLeft}");
    } finally {
      measure.mockRestore();
    }
    expect(bar).toHaveAttribute("aria-valuenow", "64");
  });

  it("shows no splitter while no row is open", async () => {
    await renderApp("/transactions", {
      width: 1280,
      fetch: api({ queries: [] }),
      today: "2026-10-17",
    });
    await screen.findByText("Year end");
    expect(
      screen.queryByRole("separator", {
        name: catalogEn["transactions.paneResize"],
      }),
    ).toBeNull();
  });

  // The assistant pane beside the page leaves it a tablet's width on a desktop viewport: the
  // record is its own page there, not a pane beside the list.
  it("opens no pane while the page region is narrower than 1024 px", async () => {
    vi.stubGlobal("ResizeObserver", regionObserver(676));

    try {
      await renderApp(`/transactions?selected=${String(groceries.id)}`, {
        width: 1280,
        fetch: api({ queries: [] }),
        today: "2026-10-17",
      });
      await screen.findByText("Year end");

      expect(
        screen.queryByRole("separator", {
          name: catalogEn["transactions.paneResize"],
        }),
      ).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // A refresh reads the whole page again, so the header's bar waits on it, not the button.
  it("shows a refresh on its button and the page header's bar and keeps the rows", async () => {
    const seen: Seen = { queries: [] };
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await renderApp("/transactions", {
      fetch: api(seen, (query) => {
        const page =
          query.get("cursor") === "page-2"
            ? json(200, { items: [older] })
            : json(200, {
                items: [groceries, uncategorized],
                next_cursor: "page-2",
              });
        return seen.queries.length > 2 ? held.then(() => page) : page;
      }),
      today: "2026-10-17",
    });
    await screen.findByText("Year end");
    const refresh = screen.getByRole("button", {
      name: catalogEn["transactions.refresh"],
    });
    await userEvent.click(refresh);
    const header = document.querySelector('[data-ui="page-header"]');
    if (!(header instanceof HTMLElement)) throw new Error("no page header");
    // The button waits on the refresh (AF-03) and the header's bar shows it at once.
    expect(within(refresh).getByRole("progressbar")).toBeInTheDocument();
    expect(await within(header).findAllByRole("progressbar")).toHaveLength(2);
    expect(screen.getByText("Padaria")).toBeInTheDocument();
    release();
    await waitFor(
      () => {
        expect(within(header).queryByRole("progressbar")).toBeNull();
      },
      { timeout: 2000 },
    );
  });

  it("names the uncategorized tab with its count and opens the queue", async () => {
    const seen: Seen = { queries: [] };
    const { router } = await renderApp("/transactions", { fetch: api(seen) });
    const tab = await screen.findByRole("tab", { name: "Uncategorized (1)" });
    await userEvent.click(tab);
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ uncategorized: true });
    });
    await waitFor(() => {
      expect(seen.queries.at(-1)?.get("uncategorized")).toBe("true");
    });
  });

  it("writes the search to the URL and the request", async () => {
    const seen: Seen = { queries: [] };
    const { router } = await renderApp("/transactions", { fetch: api(seen) });
    await screen.findByText("Weekly shop · Itau");
    await userEvent.type(
      screen.getByRole("searchbox", {
        name: catalogEn["transactions.search"],
      }),
      "pão",
    );
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ q: "pão" });
    });
    await waitFor(() => {
      expect(seen.queries.at(-1)?.get("q")).toBe("pão");
    });
  });

  it("sends the amount range of the URL and shows it under the amount field", async () => {
    const seen: Seen = { queries: [] };
    await renderApp("/transactions?amount_min=1250&amount_max=5000", {
      fetch: api(seen),
    });
    await screen.findByText("Weekly shop · Itau");
    expect(seen.queries.at(-1)?.get("amount_min")).toBe("1250");
    expect(seen.queries.at(-1)?.get("amount_max")).toBe("5000");
    // The column header and the chip of the filter.
    expect(
      await screen.findAllByText(catalogEn["transactions.filter.amount"]),
    ).toHaveLength(2);
  });

  it("shows a category from the URL under the category field", async () => {
    const seen: Seen = { queries: [] };
    await renderApp(`/transactions?account_id=${foodID}`, {
      fetch: api(seen),
    });
    await screen.findByText("Weekly shop · Itau");
    expect(
      screen.getByRole("group", { name: /^Category: / }),
    ).toBeInTheDocument();
    expect(seen.queries[0]?.get("account_id")).toBe(foodID);
  });

  // AF-02: a list that answered with zero rows keeps its empty state while a refresh runs.
  it("keeps the empty state on screen during a refresh", async () => {
    const seen: Seen = { queries: [] };
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await renderApp("/transactions", {
      fetch: api(seen, () => {
        const page = json(200, { items: [] });
        return seen.queries.length > 1 ? held.then(() => page) : page;
      }),
    });
    await screen.findByText(catalogEn["transactions.empty"]);
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["transactions.refresh"] }),
    );
    const header = document.querySelector('[data-ui="page-header"]');
    if (!(header instanceof HTMLElement)) throw new Error("no page header");
    expect(await within(header).findAllByRole("progressbar")).toHaveLength(2);
    expect(
      screen.getByText(catalogEn["transactions.empty"]),
    ).toBeInTheDocument();
    release();
  });

  it("states an empty ledger, and a filtered empty list with a way back", async () => {
    const empty = () => json(200, { items: [] });
    await renderApp("/transactions", {
      fetch: api({ queries: [] }, empty),
    });
    expect(
      await screen.findByText(catalogEn["transactions.empty"]),
    ).toBeInTheDocument();

    const seen: Seen = { queries: [] };
    const { router } = await renderApp("/transactions?q=nada", {
      fetch: api(seen, empty),
    });
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["transactions.clearFilters"],
      }),
    );
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
  });

  it("reports a failed load with a way to try again", async () => {
    let fail = true;
    await renderApp("/transactions", {
      fetch: api({ queries: [] }, () => {
        if (fail) return problem(500, "internal_error");
        return json(200, { items: [groceries] });
      }),
    });
    await screen.findByText(catalogEn["transactions.loadFailed"]);
    fail = false;
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["transactions.tryAgain"] }),
    );
    expect(await screen.findByText("Weekly shop · Itau")).toBeInTheDocument();
  });
});

describe("TransactionsPage queue", () => {
  it("keeps the queue out of the filter bar's pills", async () => {
    await renderApp("/transactions?uncategorized=true", {
      fetch: api({ queries: [] }),
    });
    await screen.findByText("Weekly shop · Itau");
    expect(screen.queryByRole("group", { name: /uncategorized/i })).toBeNull();
    expect(
      screen.getByRole("tab", { name: "Uncategorized (1)", selected: true }),
    ).toBeInTheDocument();
  });
});

describe("TransactionsPage on a phone", () => {
  // jsdom lays nothing out; a row is in view when the test says so.
  let inView = false;
  const watched = new Map<Element, IntersectionObserverCallback>();
  const reveal = () => {
    inView = true;
    for (const [target, callback] of watched) {
      callback(
        [{ target, isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    }
  };

  beforeEach(() => {
    inView = false;
    watched.clear();
    globalThis.IntersectionObserver = class {
      readonly root = null;
      readonly rootMargin = "0px";
      readonly scrollMargin = "0px";
      readonly thresholds = [0];
      #callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.#callback = callback;
      }
      observe(target: Element) {
        watched.set(target, this.#callback);
        if (inView) reveal();
      }
      unobserve(target: Element) {
        watched.delete(target);
      }
      disconnect() {
        for (const [target, callback] of watched) {
          if (callback === this.#callback) watched.delete(target);
        }
      }
      takeRecords() {
        return [];
      }
    };
  });

  // The grid asks for the next page when its last rows come into view, and not before.
  it("asks for the next page only when the end of the rows comes near", async () => {
    const seen: Seen = { queries: [] };
    await renderApp("/transactions", {
      fetch: api(seen),
      today: "2026-10-17",
      width: 390,
    });
    await screen.findByText("Padaria");
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(seen.queries.map((q) => q.get("cursor"))).toEqual([null]);
    expect(screen.queryByText("Year end")).toBeNull();

    reveal();
    expect(await screen.findByText("Year end")).toBeInTheDocument();
    expect(seen.queries.map((q) => q.get("cursor"))).toEqual([null, "page-2"]);
  });

  // Spec 2026-11-21-mobile-statement, MS2 to MS5: below 600 px the rows read as a statement,
  // grouped by day with the day's total, the amount at the end of each row. Replaces the grid's
  // phone form (the amount in the payee's cell), which the spec retires.
  it("draws the rows as a statement grouped by day", async () => {
    await renderApp("/transactions", {
      fetch: api({ queries: [] }),
      today: "2026-10-17",
      width: 390,
    });
    const list = await screen.findByRole("list", {
      name: catalogEn["nav.transactions"],
    });
    expect(screen.queryByRole("grid")).toBeNull();
    expect(
      within(list).getByRole("heading", { name: "Sat, Oct 10+R$380.00" }),
    ).toBeInTheDocument();
    const padaria = within(list).getByRole("button", { name: /^Padaria/ });
    expect(within(padaria).getByText("Mercado · Itau")).toBeInTheDocument();
    expect(within(padaria).getByText("−R$120.00")).toBeInTheDocument();
    const pix = within(list).getByRole("button", { name: /^PIX RECEBIDO/ });
    expect(
      within(pix).getByText(catalogEn["transactions.uncategorized"]),
    ).toBeInTheDocument();
    expect(within(pix).getByText("+R$500.00")).toBeInTheDocument();
  });

  // MS8: on a phone the header holds the title and the tabs; the subheading leaves.
  it("leaves the subheading out of the header", async () => {
    await renderApp("/transactions", {
      fetch: api({ queries: [] }),
      today: "2026-10-17",
      width: 390,
    });
    await screen.findByRole("list", { name: catalogEn["nav.transactions"] });
    expect(screen.queryByText(catalogEn["transactions.subtitle"])).toBeNull();
  });

  // MS11: on a phone the period is one button beside the count, under the search; the steps,
  // Today and the empty filter pills leave the first screen.
  it("puts the period and the count on one line under the search", async () => {
    await renderApp("/transactions", {
      fetch: api({ queries: [] }),
      today: "2026-10-17",
      width: 390,
    });
    await screen.findByRole("list", { name: catalogEn["nav.transactions"] });

    // An outlined control on the page margin, like the search above it: a ghost button pulled
    // past the margin drew its pressed fill against the screen's edge.
    expect(
      screen.getByRole("button", {
        name: catalogEn["transactions.period.all"],
      }),
    ).toHaveAttribute("data-variant", "outline");
    expect(await screen.findByText("2+ transactions")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: catalogEn["transactions.period.previous"],
      }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: catalogEn["transactions.filter.account"],
      }),
    ).toBeNull();
  });

  // MS12: refresh and the voided switch stand in the header menu on a phone.
  it("holds refresh and show voided in the header menu", async () => {
    const user = userEvent.setup();
    await renderApp("/transactions", {
      fetch: api({ queries: [] }),
      today: "2026-10-17",
      width: 390,
    });
    await screen.findByRole("list", { name: catalogEn["nav.transactions"] });
    expect(
      screen.queryByRole("switch", {
        name: catalogEn["transactions.showVoided"],
      }),
    ).toBeNull();

    await user.click(
      screen.getByRole("button", { name: catalogEn["transactions.actions"] }),
    );

    expect(
      await screen.findByRole("menuitem", {
        name: catalogEn["transactions.refresh"],
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitemcheckbox", {
        name: catalogEn["transactions.showVoided"],
      }),
    ).not.toBeChecked();
  });

  // MS7: Select in the header menu turns each mark into a checkbox; a tap then toggles the row
  // and the selection bar of the footer counts it.
  it("selects rows from the header menu instead of opening them", async () => {
    const user = userEvent.setup();
    const { router } = await renderApp("/transactions", {
      fetch: api({ queries: [] }),
      today: "2026-10-17",
      width: 390,
    });
    await screen.findByRole("list", { name: catalogEn["nav.transactions"] });

    await user.click(
      screen.getByRole("button", { name: catalogEn["transactions.actions"] }),
    );
    await user.click(
      await screen.findByRole("menuitem", {
        name: catalogEn["transactions.select"],
      }),
    );
    await user.click(screen.getByText("Padaria"));

    expect(
      screen.getByRole("checkbox", { name: "Select Padaria" }),
    ).toBeChecked();
    expect(await screen.findByText("1 selected")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/transactions");
  });

  // MS7: a row opens its transaction's page.
  it("opens the transaction page when a row is tapped", async () => {
    const { router } = await renderApp("/transactions", {
      fetch: api({ queries: [] }),
      today: "2026-10-17",
      width: 390,
    });
    await userEvent.click(
      await screen.findByRole("button", { name: /^Padaria/ }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/transactions/${groceries.id as string}`,
      );
    });
  });

  // PFL1: Filters opens the sheet; a row opens its list; one touch picks the value and applies it.
  it("filters by a payee from the sheet", async () => {
    const user = userEvent.setup();
    const seen: Seen = { queries: [] };
    const { router } = await renderApp("/transactions", {
      fetch: api(seen),
      today: "2026-10-17",
      width: 390,
    });

    await user.click(
      await screen.findByRole("button", {
        name: catalogEn["transactions.filters.open"],
      }),
    );
    await user.click(await screen.findByRole("button", { name: /^Payee All/ }));
    await user.click(await screen.findByRole("radio", { name: "Padaria" }));

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ payee_id: payeeID });
    });
    await waitFor(() => {
      expect(seen.queries.at(-1)?.get("payee_id")).toBe(payeeID);
    });
  });
});

describe("TransactionsPage void selection", () => {
  // A202, A203, S294.
  it("voids the selected rows with one reason and names each refusal", async () => {
    const padaria = transactionFixture({
      postings: [posting("p1", checkingID, -4500), posting("p2", foodID, 4500)],
    });
    const mercado = transactionFixture({
      id: secondID,
      description: "Mercado",
      payee_id: undefined,
      tags: [],
    });
    const bodies: unknown[] = [];
    const fetch = api(
      { queries: [] },
      () => json(200, { items: [padaria, mercado] }),
      {
        "POST /api/v1/transactions/void": async (req) => {
          bodies.push(await req.json());
          return json(200, {
            results: [
              { id: padaria.id, status: "voided" },
              { id: secondID, status: "posting_reconciled" },
            ],
          });
        },
      },
    );
    await renderApp("/transactions", { fetch, today: "2026-10-17" });
    await screen.findByText("Padaria");

    await userEvent.click(
      screen.getByRole("checkbox", { name: "Select Padaria" }),
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Select Mercado" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Void" }));
    await userEvent.type(screen.getByRole("textbox"), "duplicate");
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Void" }),
    );

    expect(
      await screen.findByText(
        `1 voided, 1 refused. Mercado: ${catalogEn["problem.posting_reconciled"]}`,
      ),
    ).toBeInTheDocument();
    expect(bodies).toEqual([
      {
        reason: "duplicate",
        items: [{ id: padaria.id }, { id: secondID }],
      },
    ]);
  });
});

describe("TransactionsPage voided filter", () => {
  const storageKey = "equori.transactions.showVoided";
  const label = catalogEn["transactions.showVoided"];

  it("leaves voided transactions out of the request until the switch is on", async () => {
    const seen: Seen = { queries: [] };
    await renderApp("/transactions", { fetch: api(seen) });
    const toggle = await screen.findByRole("switch", { name: label });
    await screen.findByText("Weekly shop · Itau");
    expect(toggle).not.toBeChecked();
    expect(seen.queries.at(-1)?.get("exclude_voided")).toBe("true");

    await userEvent.click(toggle);

    await waitFor(() => {
      expect(seen.queries.at(-1)?.has("exclude_voided")).toBe(false);
    });
    expect(screen.getByRole("switch", { name: label })).toBeChecked();
    expect(localStorage.getItem(storageKey)).toBe("true");
  });

  it("starts from the choice kept on this device", async () => {
    localStorage.setItem(storageKey, "true");
    const seen: Seen = { queries: [] };
    await renderApp("/transactions", { fetch: api(seen) });
    expect(await screen.findByRole("switch", { name: label })).toBeChecked();
    await screen.findByText("Weekly shop · Itau");
    expect(seen.queries.at(-1)?.has("exclude_voided")).toBe(false);
  });

  it("reads a damaged stored value as off", async () => {
    localStorage.setItem(storageKey, "{not json");
    await renderApp("/transactions", { fetch: api({ queries: [] }) });
    expect(
      await screen.findByRole("switch", { name: label }),
    ).not.toBeChecked();
  });

  it("draws no switch in the uncategorized queue", async () => {
    await renderApp("/transactions?uncategorized=true", {
      fetch: api({ queries: [] }),
    });
    await screen.findByText("PIX RECEBIDO");
    expect(screen.queryByRole("switch", { name: label })).toBeNull();
  });

  it("offers the voided transactions when a search finds nothing while they are hidden", async () => {
    const empty = () => json(200, { items: [] });
    const seen: Seen = { queries: [] };
    await renderApp("/transactions?q=nada", { fetch: api(seen, empty) });

    await userEvent.click(await screen.findByRole("button", { name: label }));

    await waitFor(() => {
      expect(seen.queries.at(-1)?.has("exclude_voided")).toBe(false);
    });
    expect(localStorage.getItem(storageKey)).toBe("true");
  });

  it("offers nothing extra when the voided transactions are already shown", async () => {
    localStorage.setItem(storageKey, "true");
    const empty = () => json(200, { items: [] });
    await renderApp("/transactions?q=nada", {
      fetch: api({ queries: [] }, empty),
    });
    await screen.findByText(catalogEn["transactions.noResults"]);
    expect(screen.queryByRole("button", { name: label })).toBeNull();
  });
});
