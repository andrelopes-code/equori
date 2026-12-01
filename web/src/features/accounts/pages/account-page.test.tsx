import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import {
  accountFixtures,
  accountRoutes,
  brokerageID,
  cardID,
  checkingID,
  closedID,
  money,
  reserveID,
  stockID,
  usdID,
} from "@/testing/account-api";
import { fakeApi, json, problem } from "@/testing/fake-api";
import { moneyValue } from "@/testing/money-value";
import { renderApp } from "@/testing/render-app";

type Route = (req: Request) => Response | Promise<Response>;

function api(overrides: Record<string, Route> = {}) {
  return fakeApi(
    accountRoutes({
      [`GET /api/v1/accounts/${checkingID}/reconciliation`]: () =>
        json(200, { last_reconciled_on: "2026-09-30" }),
      [`GET /api/v1/accounts/${checkingID}/balance`]: (req) => {
        const basis = new URL(req.url).searchParams.get("basis");
        return json(200, {
          account_id: checkingID,
          date: "2026-10-17",
          basis,
          balance: money(basis === "settled" ? 500000 : 524055),
        });
      },
      [`GET /api/v1/accounts/${checkingID}/projection`]: (req) =>
        json(200, {
          account_id: checkingID,
          from: "2026-10-17",
          to: new URL(req.url).searchParams.get("to"),
          opening: money(524055),
          closing: money(374055),
          points: [
            {
              date: "2026-11-05",
              occurrence_id: "o1",
              schedule_id: "s1",
              amount: money(-150000),
              balance: money(374055),
            },
          ],
        }),
      ...overrides,
    }),
  );
}

function tab(name: keyof typeof catalogEn) {
  return screen.queryByRole("tab", { name: new RegExp(`^${catalogEn[name]}`) });
}

function findTab(name: keyof typeof catalogEn) {
  return screen.findByRole("tab", { name: new RegExp(`^${catalogEn[name]}`) });
}

async function openDetails(section: HTMLElement): Promise<HTMLElement> {
  await userEvent.click(
    await within(section).findByRole("button", {
      name: catalogEn["holdings.method.open"],
    }),
  );

  return screen.findByRole("dialog");
}

const reportRoute: Record<string, Route> = {
  "GET /api/v1/reports/return": () =>
    json(200, {
      annual_bp: 1500,
      flows: [],
      opening: money(1000000),
      closing: money(1151700),
      profile: "rate",
      period_bp: 1490,
    }),
};

describe("AccountPage", () => {
  it("states the yield over 12 months of a reserve (A208 R17)", async () => {
    await renderApp(`/accounts/${reserveID}?tab=yield`, {
      fetch: api({
        "GET /api/v1/reports/return": (req) => {
          const query = new URL(req.url).searchParams;
          return json(200, {
            annual_bp: 1500,
            flows: [],
            opening: money(1000000),
            closing: money(1151700),
            profile: "rate",
            period_bp: 1490,
            benchmark: {
              index: "cdi",
              from: query.get("from"),
              until: "2026-10-16",
              days: 250,
              skipped: 0,
              return_bp: 1480,
              index_bp: 1455,
              percent_bp: 10180,
              annual_bp: 1517,
              index_annual_bp: 1490,
              excess_bp: 25,
              credits: 30,
              restarted: true,
              percent_error_bp: 250,
            },
            inflation: {
              index: "ipca",
              from: "2025-11-01",
              until: "2026-09-30",
              index_bp: 500,
              return_bp: 1350,
              real_bp: 810,
            },
          });
        },
      }),
    });
    const section = await screen.findByRole("region", {
      name: catalogEn["portfolio.yield.figure"],
    });
    expect(
      within(section).getByText(
        /^Fixed income: compared day by day with CDI\./,
      ),
    ).toBeInTheDocument();
    const details = await openDetails(section);
    const cdi = await within(details).findByRole("group", {
      name: "Compared with CDI",
    });
    expect(
      within(cdi).getByText(
        "10/18/2025 to 10/16/2026 · 250 days with a CDI rate",
      ),
    ).toBeInTheDocument();
    expect(within(cdi).getByText("15.17% a year")).toBeInTheDocument();
    expect(within(cdi).getByText("101.80% ±2.55 pp")).toBeInTheDocument();
    expect(within(cdi).getByText("Yield credits")).toBeInTheDocument();
    expect(within(cdi).getByText("30")).toBeInTheDocument();
    expect(
      within(cdi).getByText("Restarted after a flow between credits"),
    ).toBeInTheDocument();
    expect(within(cdi).getByText("14.55% (14.90% a year)")).toBeInTheDocument();
    const ipca = within(details).getByRole("group", { name: "Net of IPCA" });
    expect(
      within(ipca).getByText(
        "11/01/2025 to 09/30/2026 · months with a published IPCA",
      ),
    ).toBeInTheDocument();
    expect(within(ipca).getByText("8.10%")).toBeInTheDocument();
  });

  it("draws the figures of the yield on the page's ground, not a card inside a card (A208 R17)", async () => {
    await renderApp(`/accounts/${reserveID}?tab=yield`, {
      fetch: api({
        "GET /api/v1/reports/return": () =>
          json(200, {
            annual_bp: 1500,
            flows: [],
            opening: money(1000000),
            closing: money(1151700),
            profile: "rate",
            period_bp: 1490,
          }),
      }),
    });
    const section = await screen.findByRole("region", {
      name: catalogEn["portfolio.yield.figure"],
    });

    expect(section).not.toHaveAttribute("data-ground", "surface");
  });

  it("states what the profile means and what was left out before the details (A208 R17, RC1, RC7)", async () => {
    await renderApp(`/accounts/${reserveID}?tab=yield`, {
      fetch: api({
        "GET /api/v1/reports/return": () =>
          json(200, {
            annual_bp: 1500,
            flows: [],
            opening: money(1000000),
            closing: money(1151700),
            profile: "rate",
            benchmark: {
              index: "cdi",
              from: "2025-10-18",
              until: "2026-10-16",
              days: 250,
              skipped: 0,
              return_bp: 1480,
              index_bp: 1455,
            },
            excluded: {
              income: { amount: money(150000), categories: ["Salary"] },
            },
          }),
      }),
    });
    const section = await screen.findByRole("region", {
      name: catalogEn["portfolio.yield.figure"],
    });
    const details = await openDetails(section);
    const group = await within(details).findByRole("group", {
      name: "Compared with CDI",
    });

    const profile = within(section).getByText(
      /^Fixed income: compared day by day with CDI\./,
    );
    const excluded = within(section).getByText(
      catalogEn["portfolio.yield.excludedHint"],
    );

    expect(
      group.compareDocumentPosition(profile) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
    expect(
      group.compareDocumentPosition(excluded) &
        Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
  });

  it("states why the comparison is absent and what was left out of the yield (A208 R19, R23)", async () => {
    await renderApp(`/accounts/${reserveID}?tab=yield`, {
      fetch: api({
        "GET /api/v1/reports/return": () =>
          json(200, {
            annual_bp: 0,
            flows: [],
            opening: money(1000000),
            closing: money(1000000),
            profile: "rate",
            unavailable_reason: "single_credit",
            excluded: {
              income: { amount: money(150000), categories: ["Salary"] },
              expense: { amount: money(32050), categories: ["Taxes"] },
            },
            inflation: {
              index: "ipca",
              from: "2025-11-01",
              until: "2026-09-30",
              index_bp: 500,
              return_bp: 1350,
              real_bp: 810,
            },
          }),
      }),
    });
    const section = await screen.findByRole("region", {
      name: catalogEn["portfolio.yield.figure"],
    });

    expect(
      await within(section).findByText("Only one yield credit recorded"),
    ).toBeInTheDocument();
    const details = await openDetails(section);
    expect(
      within(section).getByText(
        "R$1,500.00 in other income / R$320.50 in other expenses in this account were treated as money in or out, not yield (Salary, Taxes).",
      ),
    ).toBeInTheDocument();
    expect(
      within(section).getByText(
        "To count a credit as yield, categorize it under Yield.",
      ),
    ).toBeInTheDocument();
    expect(
      within(details).getByRole("group", { name: "Net of IPCA" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Compared with CDI" }),
    ).not.toBeInTheDocument();
  });

  it("draws the period return of the window when the index does not apply (R17, W2)", async () => {
    await renderApp(`/accounts/${reserveID}?tab=yield`, {
      fetch: api({
        "GET /api/v1/reports/return": () =>
          json(200, {
            annual_bp: 0,
            flows: [],
            opening: money(1000000),
            closing: money(1149000),
            profile: "rate",
            period_bp: 1490,
            index: "cdi",
            unavailable_reason: "currency_mismatch",
          }),
      }),
    });
    const section = await screen.findByRole("region", {
      name: catalogEn["portfolio.yield.figure"],
    });
    const details = await openDetails(section);
    const period = await within(details).findByRole("group", {
      name: "In the period",
    });

    expect(
      within(period).getByText("Return in the period"),
    ).toBeInTheDocument();
    expect(within(period).getByText("14.90%")).toBeInTheDocument();
    expect(within(period).getByText(/ to .* · 365 days$/)).toBeInTheDocument();
    expect(
      within(section).getByText(
        "Values in BRL: CDI applies to another currency",
      ),
    ).toBeInTheDocument();
  });

  it("states a reason alone, without a period return of 0.00%, when no yield was recorded (R17, W2)", async () => {
    await renderApp(`/accounts/${reserveID}?tab=yield`, {
      fetch: api({
        "GET /api/v1/reports/return": () =>
          json(200, {
            annual_bp: 0,
            flows: [],
            opening: money(1000000),
            closing: money(1000000),
            profile: "rate",
            period_bp: 0,
            unavailable_reason: "no_yield_recorded",
          }),
      }),
    });
    const section = await screen.findByRole("region", {
      name: catalogEn["portfolio.yield.figure"],
    });

    expect(
      await within(section).findByText("No yield recorded in the period"),
    ).toBeInTheDocument();
    expect(within(section).queryByText("0.00%")).not.toBeInTheDocument();
    expect(within(section).queryByRole("group")).not.toBeInTheDocument();
  });

  it("asks no yield for a checking account (A208 R17)", async () => {
    const asked: string[] = [];
    await renderApp(`/accounts/${checkingID}`, {
      fetch: api({
        "GET /api/v1/reports/return": (req) => {
          asked.push(new URL(req.url).searchParams.get("account_id") ?? "");
          return json(500, {});
        },
      }),
    });
    const figures = await screen.findByRole("region", {
      name: catalogEn["account.figures"],
    });
    await within(figures).findByText(catalogEn["account.figure.reconciled"]);
    expect(asked).toEqual([]);
  });

  it("offers the yield tab on a measured account (A208 R17)", async () => {
    await renderApp(`/accounts/${reserveID}`, { fetch: api(reportRoute) });

    expect(await findTab("account.tab.yield")).toBeInTheDocument();
  });

  it("offers no yield tab on an account that is not measured (A208 R17)", async () => {
    await renderApp(`/accounts/${checkingID}`, { fetch: api() });
    expect(await findTab("account.tab.sync")).toBeInTheDocument();
    expect(tab("account.tab.yield")).not.toBeInTheDocument();
  });

  it("keeps the yield out of the movements tab on a wide screen (A208 R17)", async () => {
    await renderApp(`/accounts/${reserveID}`, { fetch: api(reportRoute) });
    await findTab("account.tab.yield");
    await screen.findByRole("region", { name: catalogEn["account.figures"] });

    expect(
      screen.queryByRole("region", {
        name: catalogEn["portfolio.yield.figure"],
      }),
    ).not.toBeInTheDocument();
  });

  it("opens the yield from its tab and writes the tab in the address (A208 R17)", async () => {
    const user = userEvent.setup();
    const { router } = await renderApp(`/accounts/${reserveID}`, {
      fetch: api(reportRoute),
    });

    await user.click(await findTab("account.tab.yield"));

    expect(
      await screen.findByRole("region", {
        name: catalogEn["portfolio.yield.figure"],
      }),
    ).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ tab: "yield" });
  });

  it("keeps the yield under the movements on a phone, which has no yield tab (A208 R17, ADR 027 S5)", async () => {
    await renderApp(`/accounts/${reserveID}?tab=yield`, {
      width: 390,
      fetch: api(reportRoute),
    });

    expect(
      await screen.findByRole("region", {
        name: catalogEn["portfolio.yield.figure"],
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("tablist", { name: catalogEn["account.tabs"] }),
    ).toBeNull();
  });

  it("spreads the ledger's load-more button across the line on a phone", async () => {
    await renderApp(`/accounts/${checkingID}`, {
      width: 390,
      fetch: api({
        "GET /api/v1/transactions": () =>
          json(200, { items: [], next_cursor: "next" }),
      }),
    });

    expect(
      await screen.findByRole("button", { name: catalogEn["ledger.more"] }),
    ).toHaveAttribute("data-full-width");
  });

  it("names the account with its kind and when it was last reconciled", async () => {
    await renderApp(`/accounts/${checkingID}`, { fetch: api() });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Nubank" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Reconciled on 09\/30\/2026/),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(catalogEn["kind.title.checking"]).length,
    ).toBeGreaterThan(0);
  });

  it("sends a card to the cards destination", async () => {
    const { router } = await renderApp(`/accounts/${cardID}`, { fetch: api() });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/cards/${cardID}`);
    });
  });

  it("says the account does not exist and keeps the way back", async () => {
    const missing = "a1000000-0000-4000-8000-0000000000ff";
    await renderApp(`/accounts/${missing}`, {
      fetch: api({
        [`GET /api/v1/accounts/${missing}`]: () => problem(404, "not_found"),
      }),
    });
    expect(
      await screen.findByText(catalogEn["account.notFound"]),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("link", { name: catalogEn["nav.accounts"] })
        .some((link) => link.getAttribute("data-part") === "back"),
    ).toBe(true);
  });

  it("offers to try again after a failed read", async () => {
    let failing = true;
    await renderApp(`/accounts/${checkingID}`, {
      fetch: api({
        [`GET /api/v1/accounts/${checkingID}`]: () =>
          failing ? problem(503, "server_busy") : json(200, accountFixtures[0]),
      }),
    });
    const retry = await screen.findByRole("button", {
      name: catalogEn["common.retry"],
    });
    failing = false;
    await userEvent.click(retry);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Nubank" }),
    ).toBeInTheDocument();
  });

  // A275 PS3, PS4: the figure is the settled balance; the note and the popover name what settles.
  it("reads the settled balance, what settles next and the projection in 30 days", async () => {
    const tos: (string | null)[] = [];
    await renderApp(`/accounts/${checkingID}`, {
      fetch: api({
        [`GET /api/v1/accounts/${checkingID}/projection`]: (req) => {
          tos.push(new URL(req.url).searchParams.get("to"));
          return json(200, {
            account_id: checkingID,
            from: "2026-10-17",
            to: "2026-11-16",
            opening: money(524055),
            closing: money(374055),
            points: [],
          });
        },
        "GET /api/v1/transactions": (req) =>
          json(200, {
            items:
              new URL(req.url).searchParams.get("unsettled_on") === "2026-10-17"
                ? [pendingSale]
                : [],
          }),
      }),
    });
    const figures = await screen.findByRole("region", {
      name: catalogEn["account.figures"],
    });
    expect(
      await within(figures).findByText(moneyValue("R$5,000.00")),
    ).toBeInTheDocument();
    expect(
      await within(figures).findByText("R$5,240.55 after settlement"),
    ).toBeInTheDocument();
    expect(
      await within(figures).findByText(moneyValue("R$3,740.55")),
    ).toBeInTheDocument();
    expect(tos).toContain("2026-11-16");

    await userEvent.click(
      within(figures).getByRole("button", {
        name: catalogEn["account.pending.open"],
      }),
    );
    const list = await screen.findByRole("dialog", {
      name: catalogEn["account.pending.title"],
    });
    expect(within(list).getByText("Sale of PETR4")).toBeInTheDocument();
    expect(within(list).getByText("R$240.55")).toBeInTheDocument();
    expect(within(list).getByText("Balance R$5,240.55")).toBeInTheDocument();
  });

  it("shows the progress of a goal that covers the account", async () => {
    await renderApp(`/accounts/${reserveID}`, {
      fetch: api({
        "GET /api/v1/goals": () =>
          json(200, {
            items: [
              {
                id: "g1",
                name: "Viagem",
                target: money(2000000),
                due_on: "2027-06-30",
                account_ids: [reserveID],
                current: money(1000000),
                remaining: money(1000000),
                progress_bp: 5000,
              },
            ],
          }),
      }),
    });
    const figures = await screen.findByRole("region", {
      name: catalogEn["account.figures"],
    });
    expect(await within(figures).findByText("Viagem")).toBeInTheDocument();
    expect(within(figures).getByText(/50%/)).toBeInTheDocument();
  });

  it("charts the balance of the last 90 days", async () => {
    const froms: (string | null)[] = [];
    await renderApp(`/accounts/${checkingID}`, {
      fetch: api({
        "GET /api/v1/reports/balances": (req) => {
          froms.push(new URL(req.url).searchParams.get("from"));
          return json(200, { items: [] });
        },
      }),
    });
    await waitFor(() => {
      expect(froms).toContain("2026-07-20");
    });
  });

  it("offers positions only for a brokerage account and sync only for a linked one", async () => {
    await renderApp(`/accounts/${checkingID}`, { fetch: api() });
    await screen.findByRole("heading", { level: 1, name: "Nubank" });
    expect(await findTab("account.tab.sync")).toBeInTheDocument();
    expect(tab("account.tab.positions")).not.toBeInTheDocument();
  });

  it("offers positions on a brokerage account", async () => {
    await renderApp(`/accounts/${brokerageID}`, { fetch: api() });
    await screen.findByRole("heading", { level: 1, name: "Corretora" });
    expect(await findTab("account.tab.positions")).toBeInTheDocument();
    expect(tab("account.tab.sync")).not.toBeInTheDocument();
  });

  it("closes the account on a date and states a balance left in it", async () => {
    const bodies: unknown[] = [];
    await renderApp(`/accounts/${checkingID}`, {
      fetch: api({
        [`POST /api/v1/accounts/${checkingID}/close`]: async (req) => {
          bodies.push(await req.json());
          return problem(409, "account_not_empty");
        },
      }),
    });
    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["account.more"] }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: catalogEn["account.close"] }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", {
        name: catalogEn["account.closeConfirm"],
      }),
    );
    expect(
      await within(dialog).findByText(catalogEn["problem.account_not_empty"], {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(bodies).toEqual([{ closed_on: "2026-10-17" }]);
  });

  it("reopens a closed account", async () => {
    const sent: string[] = [];
    await renderApp(`/accounts/${closedID}`, {
      fetch: api({
        [`POST /api/v1/accounts/${closedID}/reopen`]: () => {
          sent.push("reopen");
          return json(200, { ...accountFixtures[9], closed_on: undefined });
        },
      }),
    });
    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["account.more"] }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: catalogEn["account.reopen"],
      }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", {
        name: catalogEn["account.reopenConfirm"],
      }),
    );
    await waitFor(() => {
      expect(sent).toEqual(["reopen"]);
    });
  });

  it("records a trade from the page of a security account, with the account chosen", async () => {
    const { router } = await renderApp(`/accounts/${stockID}`, {
      fetch: api(),
    });
    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["trade.record"] }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/transactions/new");
    });
    expect(router.state.location.search).toEqual({
      account_id: stockID,
      kind: "trade",
    });
  });

  it("records an income from the page of a security account, with the account chosen", async () => {
    const { router } = await renderApp(`/accounts/${stockID}`, {
      fetch: api(),
    });
    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["income.record"] }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/transactions/new");
    });
    expect(router.state.location.search).toEqual({
      account_id: stockID,
      kind: "investment_income",
    });
  });

  it("records a currency exchange from the page of a foreign currency account, with the account chosen", async () => {
    const { router } = await renderApp(`/accounts/${usdID}`, {
      fetch: api(),
    });
    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["exchange.record"] }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/transactions/new");
    });
    expect(router.state.location.search).toEqual({
      account_id: usdID,
      kind: "exchange",
    });
  });

  it("offers no exchange on an account in the base currency", async () => {
    await renderApp(`/accounts/${checkingID}`, { fetch: api() });
    await screen.findByRole("button", {
      name: catalogEn["account.recordBalance"],
    });
    expect(
      screen.queryByRole("button", { name: catalogEn["exchange.record"] }),
    ).toBeNull();
  });

  it("offers no trade on an account that holds a currency", async () => {
    await renderApp(`/accounts/${checkingID}`, { fetch: api() });
    await screen.findByRole("button", {
      name: catalogEn["account.recordBalance"],
    });
    expect(
      screen.queryByRole("button", { name: catalogEn["trade.record"] }),
    ).toBeNull();
  });
});

const pendingSale = {
  id: "t-pending",
  date: "2026-10-16",
  description: "Sale of PETR4",
  postings: [
    {
      id: "p-pending",
      account_id: checkingID,
      amount: money(24055),
      weight: money(24055),
      status: "pending",
      settled_on: "2026-10-19",
    },
  ],
};
