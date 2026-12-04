import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import { formatDate } from "@/i18n/format";
import { fakeApi, json, problem } from "@/testing/fake-api";
import { expectNoAmounts, hideAmounts } from "@/testing/privacy";
import { renderApp } from "@/testing/render-app";
import {
  accountFixtures,
  accountRoutes,
  cardRoutes,
  reserveID,
  cardID,
  closedStatementID,
  openStatementID,
  statement,
  connectionFixture,
  checkingID,
  foodID,
  money,
} from "@/testing/account-api";
import {
  categories,
  budgets,
  foodBudget,
  fuelBudget,
  parkingBudget,
  progressByBudget,
} from "@/testing/budget-api";
import { occurrence, salaryID, schedules } from "@/testing/planning-api";
import { indicatorsFixture } from "@/testing/report-api";

const incomeID = "a1000000-0000-4000-8000-0000000000f1";
const accounts = [
  ...accountFixtures,
  {
    ...accountFixtures[0],
    id: incomeID,
    name: "Salário",
    class: "income",
    kind: undefined,
    institution_id: undefined,
  },
];

const categoryNames = [
  "Rent",
  "Food",
  "Fuel",
  "Health",
  "Gifts",
  "Travel",
  "Pets",
];
const categoryAccounts = categoryNames.map((name, i) => ({
  ...accountFixtures[0],
  id: `cat-${String(i)}`,
  name,
  class: "expense",
  kind: undefined,
  institution_id: undefined,
}));

function tx(postings: [string, number][]) {
  return {
    id: "t",
    date: "2026-10-05",
    postings: postings.map(([account_id, amount]) => ({
      account_id,
      amount: money(amount),
    })),
  };
}

function netWorth(req: Request) {
  const date = new URL(req.url).searchParams.get("date");
  // S129 at the end of September, 150.00 less than today.
  const assets = date === "2026-09-30" ? 205500 : 220500;
  return json(200, {
    assets: money(assets),
    liabilities: money(120000),
    net: money(assets - 120000),
  });
}

function api(overrides: Record<string, (req: Request) => Response> = {}) {
  return fakeApi({
    ...accountRoutes({
      "GET /api/v1/accounts": () =>
        json(200, { items: [...accounts, ...categoryAccounts] }),
    }),
    ...Object.fromEntries(
      accountFixtures.map((a) => [
        `GET /api/v1/accounts/${a.id}/projection`,
        () => json(200, { opening: money(0), points: [] }),
      ]),
    ),
    ...cardRoutes(),
    ...Object.fromEntries(
      accountFixtures.flatMap((a) => [
        [`GET /api/v1/accounts/${a.id}/reconciliation`, () => json(200, {})],
        [
          `GET /api/v1/accounts/${a.id}/unconfirmed`,
          () => json(200, { items: [] }),
        ],
      ]),
    ),
    "GET /api/v1/schedules": () => json(200, { items: schedules }),
    "GET /api/v1/occurrences": () => json(200, { items: [] }),
    "GET /api/v1/budgets": () => json(200, { items: [] }),
    "GET /api/v1/fixed-income-events": () => json(200, { items: [] }),
    "GET /api/v1/commitments": () =>
      json(200, {
        month: "2026-10",
        installments: money(100000),
        occurrences: money(200000),
        total: money(300000),
      }),
    "GET /api/v1/reports/net-worth": netWorth,
    "GET /api/v1/reports/indicators": () => json(200, indicatorsFixture()),
    "GET /api/v1/reports/categories": () =>
      json(200, {
        items: categoryAccounts.map((a, i) => ({
          account_id: a.id,
          total: money((i + 1) * 1000),
          subtree_total: money((i + 1) * 1000),
        })),
      }),
    "GET /api/v1/transactions": () =>
      json(200, {
        items: [
          tx([
            [checkingID, 100000],
            [incomeID, -100000],
          ]),
          tx([
            [checkingID, -2500],
            [foodID, 2500],
          ]),
        ],
      }),
    ...overrides,
  });
}

beforeEach(() => {
  localStorage.clear();
});

function block(name: string) {
  return screen.getByRole("article", { name });
}

describe("overview page", () => {
  // Design, Camada 3: the steps a newcomer has left lead to their screens.
  it("leaves the first steps out once dismissed, in this browser", async () => {
    const first = await renderApp("/", { fetch: api() });
    await screen.findByRole("list", { name: catalogEn["firstSteps.title"] });

    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["firstSteps.dismiss"] }),
    );

    expect(
      screen.queryByRole("list", { name: catalogEn["firstSteps.title"] }),
    ).not.toBeInTheDocument();
    first.unmount();

    await renderApp("/", { fetch: api() });
    await screen.findByRole("heading", { level: 1 });
    expect(
      screen.queryByRole("list", { name: catalogEn["firstSteps.title"] }),
    ).not.toBeInTheDocument();
  });

  it("shows the first steps done and leads to the next one", async () => {
    await renderApp("/", { fetch: api() });

    const steps = await screen.findByRole("list", {
      name: catalogEn["firstSteps.title"],
    });

    expect(within(steps).getAllByRole("listitem")).toHaveLength(3);
    expect(
      screen.getByText(
        catalogEn["firstSteps.progress"]
          .replace("{done}", "2")
          .replace("{total}", "3"),
      ),
    ).toBeVisible();
    expect(
      screen.getByRole("link", {
        name: catalogEn["firstSteps.action.categories"],
      }),
    ).toHaveAttribute("href", "/transactions?uncategorized=true");
    expect(
      screen.getByRole("link", { name: catalogEn["firstSteps.guide"] }),
    ).toHaveAttribute("href", "/help/first-month");
  });

  it("hides a block in the edit mode and adds it back", async () => {
    await renderApp("/", { width: 800, fetch: api() });
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["overview.block.edit"],
      }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Rearrange Goals" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Hide" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("article", { name: "Goals" })).toBeNull();
    });
    // The choice survives a new visit.
    cleanup();
    await renderApp("/", { width: 800, fetch: api() });
    await screen.findByRole("article", { name: "Attention" });
    expect(screen.queryByRole("article", { name: "Goals" })).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["overview.block.edit"] }),
    );
    await userEvent.click(screen.getByRole("button", { name: /Add widget/ }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Goals" }),
    );
    expect(
      await screen.findByRole("article", { name: "Goals" }),
    ).toBeInTheDocument();
  });

  // Analytics design 5.2, Storage: another browser draws the layout kept with the member.
  it("draws the layout the member's appearance holds", async () => {
    await renderApp("/", { width: 800, fetch: api() });
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["overview.block.edit"],
      }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Rearrange Goals" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Hide" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("article", { name: "Goals" })).toBeNull();
    });
    const stored = localStorage.getItem("equori.overview.layout") ?? "";
    cleanup();
    localStorage.clear();

    await renderApp("/", {
      width: 800,
      fetch: api({
        "GET /api/v1/me/appearance": () =>
          json(200, { "overview.layout": stored }),
      }),
    });

    await screen.findByRole("article", { name: "Attention" });
    await waitFor(() => {
      expect(screen.queryByRole("article", { name: "Goals" })).toBeNull();
    });
  });

  it.each([800, 1280])(
    "places the spending pace at %i px as a widget that hides",
    async (width) => {
      await renderApp("/", { width, fetch: api() });

      await screen.findByRole("article", { name: "Spending pace" });
      await userEvent.click(
        screen.getByRole("button", { name: catalogEn["overview.block.edit"] }),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Rearrange Spending pace" }),
      );

      expect(
        await screen.findByRole("menuitem", { name: "Hide" }),
      ).toBeInTheDocument();
    },
  );

  it("keeps the attention list without a hide entry", async () => {
    await renderApp("/", { width: 1280, fetch: api() });
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["overview.block.edit"],
      }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Rearrange Attention" }),
    );
    await screen.findAllByRole("menuitem");
    expect(screen.queryByRole("menuitem", { name: "Hide" })).toBeNull();
  });

  it("S129: shows assets, liabilities, net and the change against the previous month end", async () => {
    await renderApp("/", { width: 800, fetch: api() });
    const assets = await screen.findByRole("article", { name: "You own" });
    await waitFor(() => {
      expect(assets).toHaveTextContent("2,205.00");
    });
    expect(block("You owe")).toHaveTextContent("1,200.00");
    expect(block("Net worth")).toHaveTextContent("1,005.00");
    expect(block("Net worth")).toHaveTextContent("+17.5%");
  });

  it.each([800, 1280])(
    "links the net worth to the reports tab at %i px",
    async (width) => {
      await renderApp("/", { width, fetch: api() });
      const worth = await screen.findByRole("article", { name: "Net worth" });
      const link = await within(worth).findByRole("link", {
        name: catalogEn["overview.netWorth.open"],
      });
      expect(link).toHaveAttribute("href", "/reports");
    },
  );

  it("shows the income, outflow and result of the month", async () => {
    await renderApp("/", { width: 800, fetch: api() });
    const income = await screen.findByRole("article", { name: "Income" });
    await waitFor(() => {
      expect(income).toHaveTextContent("1,000.00");
    });
    expect(block("Outflow")).toHaveTextContent("25.00");
    expect(block("Month result")).toHaveTextContent("975.00");
    expect(block("Month result")).toHaveTextContent(
      "Income minus outflow of the Available group",
    );
    // Income and outflow have no note: a help control there opens an empty popover.
    expect(
      within(income).queryByRole("button", { name: "About Income" }),
    ).toBeNull();
    expect(
      within(block("Outflow")).queryByRole("button", { name: "About Outflow" }),
    ).toBeNull();

    await userEvent.setup().click(
      within(block("Month result")).getByRole("button", {
        name: "About Month result",
      }),
    );

    expect(
      await screen.findByText(catalogEn["overview.figures.resultHelp"]),
    ).toBeVisible();
  });

  it("lists the five largest categories of the month", async () => {
    await renderApp("/", { width: 800, fetch: api() });
    const spending = await screen.findByRole("article", {
      name: "Spending by category",
    });
    await waitFor(() => {
      expect(within(spending).getAllByRole("listitem")).toHaveLength(5);
    });
    const names = within(spending)
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(names[0]).toContain("Pets");
    expect(names[4]).toContain("Fuel");
    expect(spending).not.toHaveTextContent("Rent");
    expect(spending).not.toHaveTextContent("Food");
  });

  it("keeps the other blocks when one operation fails", async () => {
    await renderApp("/", {
      width: 800,
      fetch: api({
        "GET /api/v1/reports/net-worth": () => problem(500, "internal_error"),
      }),
    });
    const worth = await screen.findByRole("article", { name: "Net worth" });
    await within(worth).findByRole("button", { name: "Try again" });
    const spending = await screen.findByRole("article", {
      name: "Spending by category",
    });
    await waitFor(() => {
      expect(spending).toHaveTextContent("Pets");
    });
  });

  it("masks every amount in privacy mode", async () => {
    hideAmounts();
    const { container } = await renderApp("/", { width: 800, fetch: api() });
    const spending = await screen.findByRole("article", {
      name: "Spending by category",
    });
    await waitFor(() => {
      expect(spending).toHaveTextContent("Pets");
    });
    await waitFor(() => {
      expect(block("Net worth")).toHaveTextContent("•");
    });
    expectNoAmounts(container, ["2,205.00", "1,005.00", "975.00"]);
  });

  // Spec 2026-11-21-mobile-accounts, MA4: on a phone the header's sentence was cut at its action
  // and the first steps' sentence took three lines beside their progress; the steps say it.
  it("draws neither the subheading nor the first steps' sentence on a phone", async () => {
    await renderApp("/", { fetch: api(), width: 390 });
    await screen.findByRole("list", { name: catalogEn["firstSteps.title"] });

    expect(screen.queryByText(catalogEn["overview.subtitle"])).toBeNull();
    expect(screen.queryByText(catalogEn["firstSteps.description"])).toBeNull();
  });

  // MA4: beside a trend, the comparison of a figure took two lines on a phone; the trend takes its
  // own row under the figure.
  it("stacks each figure's trend under it on a phone", async () => {
    await renderApp("/", { fetch: api(), width: 390 });
    await screen.findByRole("article", { name: "Net worth" });

    const cards = document.querySelectorAll('[data-ui="stat-card"]');

    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      expect(card).toHaveAttribute("data-layout", "stacked");
    }
  });

  it("puts the attention list before the figures on a phone", async () => {
    await renderApp("/", { fetch: api(), width: 390 });
    const attention = await screen.findByRole("article", { name: "Attention" });
    const worth = await screen.findByRole("article", { name: "Net worth" });
    expect(
      attention.compareDocumentPosition(worth) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  // A layout arranged at the desk left the phone's figures in its gaps: on a phone the widgets
  // stand in the page's order, and the edit mode only hides and shows them.
  it("keeps the page's order on a phone whatever the desk stored", async () => {
    measureGrid(358);
    const stored = JSON.stringify({
      v: 2,
      items: [
        ["goals", 0, 0, 6, 4],
        ["spending", 6, 0, 6, 5],
        ["attention", 8, 9, 4, 8],
      ],
    });
    await renderApp("/", {
      width: 390,
      fetch: api({
        "GET /api/v1/me/appearance": () =>
          json(200, { "overview.layout": stored }),
      }),
    });
    await screen.findByRole("article", { name: "Goals" });

    const names = screen
      .getAllByRole("article")
      .map((article) => article.querySelector("h2, h3")?.textContent ?? "");

    expect(names).toEqual([
      "Attention",
      "You own",
      "You owe",
      "Net worth",
      "Savings rate",
      "Liquidity",
      "Committed income",
      "Debt to income",
      "Income",
      "Outflow",
      "Month result",
      "Spending pace",
      "Spending by category",
      "Upcoming",
      "Cards",
      "Budgets",
      "Goals",
    ]);
  });

  // The Enter button of a note's costs fell under its title on a phone: every end of the
  // attention list is a figure or a button that stays on its row's line.
  it("keeps each attention row on one line on a phone", async () => {
    await renderApp("/", { fetch: api(), width: 390 });
    const attention = await screen.findByRole("article", { name: "Attention" });
    await waitFor(() => {
      expect(
        attention.querySelectorAll('[data-ui="list-item"]').length,
      ).toBeGreaterThan(0);
    });

    for (const row of attention.querySelectorAll('[data-ui="list-item"]')) {
      expect(row).toHaveAttribute("data-end-placement", "beside");
      expect(row).toHaveAttribute("data-truncate");
    }
  });

  it("offers only Hide for a widget on a phone", async () => {
    measureGrid(358);
    await renderApp("/", { fetch: api(), width: 390 });
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["overview.block.edit"],
      }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Rearrange Goals" }),
    );

    await screen.findByRole("menuitem", { name: /Hide/ });

    expect(screen.queryByRole("menuitem", { name: /Move up/ })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /Wider/ })).toBeNull();
    // A phone has no Alt or Shift and nothing moves there.
    expect(screen.queryByText(/Alt with an arrow/)).toBeNull();
    // The attention list neither moves nor hides: on a phone it has no handle.
    expect(
      screen.queryByRole("button", { name: "Rearrange Attention" }),
    ).toBeNull();
  });

  describe("second row", () => {
    const upcoming = [
      occurrence(
        "1",
        "e1000000-0000-4000-8000-000000000001",
        "2026-09-05",
        210000,
        "overdue",
      ),
      occurrence(
        "2",
        "e1000000-0000-4000-8000-000000000001",
        "2026-10-05",
        210000,
        "overdue",
      ),
      occurrence("4", salaryID, "2026-10-20", 500000, "expected"),
      occurrence("5", salaryID, "2026-10-30", 500000, "expected"),
    ];
    const progress: Record<string, [number, number]> = {
      [foodBudget.id]: [180000, 190000],
      [fuelBudget.id]: [40000, 36000],
      [parkingBudget.id]: [10000, 4000],
    };
    const goal = {
      id: "g1",
      name: "Trip",
      target: money(1000000),
      due_on: "2027-06-01",
      account_ids: [],
      current: money(250000),
      remaining: money(750000),
      progress_bp: 2500,
    };
    const full = () =>
      api({
        "GET /api/v1/accounts": () =>
          json(200, {
            items: [...accounts, ...categoryAccounts, ...categories],
          }),
        "GET /api/v1/occurrences": () => json(200, { items: upcoming }),
        "GET /api/v1/budgets": () => json(200, { items: budgets }),
        "GET /api/v1/goals": () => json(200, { items: [goal] }),
        ...Object.fromEntries(
          [foodBudget, fuelBudget, parkingBudget].map((b) => [
            `GET /api/v1/budgets/${b.id}/progress`,
            () => {
              const [planned, spent] = progress[b.id] ?? [0, 0];
              return json(200, {
                month: "2026-10",
                planned: money(planned),
                carried: money(0),
                spent: money(spent),
                available: money(planned - spent),
              });
            },
          ]),
        ),
      });

    it("lists the overdue occurrences and those of the next 7 days", async () => {
      await renderApp("/", { fetch: full() });
      const region = await screen.findByRole("article", { name: "Upcoming" });
      await waitFor(() => {
        expect(within(region).getAllByRole("listitem")).toHaveLength(3);
      });
      expect(region).toHaveTextContent("Rent");
      expect(region).toHaveTextContent("Salary");
    });

    it("groups the overdue occurrences, writes each deadline and totals the window", async () => {
      await renderApp("/", { fetch: full() });
      const region = await screen.findByRole("article", { name: "Upcoming" });
      const late = await within(region).findByRole("list", { name: "Overdue" });
      const next = within(region).getByRole("list", { name: "Next 7 days" });

      // Today is 2026-10-17: the rents of 2026-09-05 and 2026-10-05 are 42 and 12 days late.
      expect(within(late).getAllByRole("listitem")).toHaveLength(2);
      expect(late).toHaveTextContent("overdue 42 days ago");
      expect(late).toHaveTextContent("overdue 12 days ago");
      expect(region).toHaveTextContent("Overdue · 2");
      expect(region).toHaveTextContent("until 10/24");
      expect(within(next).getAllByRole("listitem")).toHaveLength(1);
      expect(next).toHaveTextContent("in 3 days · income");
      expect(next).toHaveTextContent("+R$");
      expect(region).toHaveTextContent(/Leaving\s*R\$\s*4,200\.00/);
      expect(region).toHaveTextContent(/Entering\s*R\$\s*5,000\.00/);
    });

    it("stacks the cards as a wallet, totals what is due and details the chosen card", async () => {
      await renderApp("/", { fetch: full() });
      const region = await screen.findByRole("article", { name: "Cards" });
      // Today is 2026-10-17: October's statement owes 1,800.00 and is due in 8 days.
      const radio = await within(region).findByRole("radio", {
        name: "Itaú Visa, R$1,800.00 to pay, due 10/25",
      });

      expect((radio as HTMLInputElement).checked).toBe(true);
      expect(region).toHaveTextContent("To pay · all cards");
      expect(region).toHaveTextContent("1 statement · due 10/25");
      expect(region).toHaveTextContent("closes 11/05");
      // 8,000.00 of limit and 5,500.00 free: 2,500.00 in use, 31%.
      expect(region).toHaveTextContent("31% used");
      expect(region).toHaveTextContent("5,500.00");
      expect(
        within(region)
          .getByRole("link", { name: /1,800\.00/ })
          .getAttribute("href"),
      ).toBe(`/cards/${cardID}/statements/${closedStatementID}`);
      expect(
        within(region)
          .getByRole("link", { name: /2,500\.00/ })
          .getAttribute("href"),
      ).toBe(`/cards/${cardID}/statements/${openStatementID}`);
    });

    it("draws the deck only after the reads of its faces' colour", async () => {
      const answers: ((response: Response) => void)[] = [];
      const institutions = new Promise<Response>((resolve) => {
        answers.push(resolve);
      });
      const answer = (response: Response) => {
        answers[0]?.(response);
      };
      const served = full();
      let statements = 0;
      const fetch: typeof globalThis.fetch = async (input, init) => {
        const path = new URL(new Request(input, init).url).pathname;

        if (path === "/api/v1/institutions") return institutions;

        const response = await served(input, init);

        if (path === `/api/v1/accounts/${cardID}/statements`) statements++;

        return response;
      };
      await renderApp("/", { fetch });
      const region = await screen.findByRole("article", { name: "Cards" });

      await waitFor(() => {
        expect(statements).toBeGreaterThan(0);
      });
      await act(async () => {
        await Promise.resolve();
      });

      expect(within(region).queryByRole("radio")).toBeNull();

      answer(json(200, { items: [] }));

      expect(await within(region).findByRole("radio")).toBeInTheDocument();
    });

    it("lists the overspent and the near-limit budgets only", async () => {
      await renderApp("/", { fetch: full() });
      const region = await screen.findByRole("article", { name: "Budgets" });
      await waitFor(() => {
        expect(within(region).getAllByRole("listitem")).toHaveLength(2);
      });
      expect(region).toHaveTextContent("Food");
      expect(region).toHaveTextContent("Fuel");
      expect(region).not.toHaveTextContent("Parking");
    });

    it("shows the progress of each goal", async () => {
      await renderApp("/", { fetch: full() });
      const region = await screen.findByRole("article", { name: "Goals" });
      await waitFor(() => {
        expect(region).toHaveTextContent("Trip");
      });
      expect(region).toHaveTextContent("25%");
    });

    it("states each budget's spending against its amount and opens the budget", async () => {
      await renderApp("/", { fetch: full() });
      const region = await screen.findByRole("article", { name: "Budgets" });
      const food = await within(region).findByRole("link", { name: /^Food/ });
      expect(food).toHaveTextContent("R$1,900.00 of R$1,800.00");
      expect(food).toHaveTextContent("R$100.00 over the budget");
      expect(food.getAttribute("href")).toContain(
        `/planning/budgets/${foodBudget.id}`,
      );
      expect(
        within(region).getByRole("link", { name: /^Fuel/ }),
      ).toHaveTextContent("R$40.00 left");
    });

    it("states each goal's saving, its target and the months left", async () => {
      await renderApp("/", { fetch: full() });
      const region = await screen.findByRole("article", { name: "Goals" });
      const trip = await within(region).findByRole("link", { name: /^Trip/ });
      expect(trip).toHaveTextContent("R$2,500.00 of R$10,000.00");
      expect(trip).toHaveTextContent("8 months left");
      expect(within(trip).getByRole("meter", { name: "Trip" })).toHaveAttribute(
        "aria-valuenow",
        "25",
      );
    });

    it("keeps the goals when the occurrences fail", async () => {
      await renderApp("/", {
        fetch: api({
          "GET /api/v1/occurrences": () => problem(500, "internal_error"),
          "GET /api/v1/goals": () => json(200, { items: [goal] }),
        }),
      });
      const upcomingRegion = await screen.findByRole("article", {
        name: "Upcoming",
      });
      await within(upcomingRegion).findByRole("button", { name: "Try again" });
      const goals = await screen.findByRole("article", { name: "Goals" });
      await waitFor(() => {
        expect(goals).toHaveTextContent("Trip");
      });
    });
  });

  describe("attention list", () => {
    const uncategorized = (items: unknown[]) => (req: Request) =>
      new URL(req.url).searchParams.get("uncategorized") === "true"
        ? json(200, { items })
        : json(200, { items: [] });
    const stuck = { ...connectionFixture, state: "failed" };
    const reconciliation = {
      open_difference: {
        assertion_id: "as1",
        date: "2026-10-15",
        difference: money(-1500),
      },
    };

    it("ranks what needs a decision and links each source", async () => {
      await renderApp("/", {
        fetch: api({
          "GET /api/v1/transactions": uncategorized([{}, {}, {}]),
          [`GET /api/v1/accounts/${checkingID}/unconfirmed`]: () =>
            json(200, { items: [{}, {}] }),
          "GET /api/v1/connections": () =>
            json(200, { items: [connectionFixture, stuck] }),
          [`GET /api/v1/accounts/${reserveID}/reconciliation`]: () =>
            json(200, reconciliation),
        }),
      });
      const region = await screen.findByRole("article", { name: "Attention" });
      await waitFor(() => {
        expect(within(region).getAllByRole("listitem")).toHaveLength(3);
      });
      const rows = within(region)
        .getAllByRole("listitem")
        .map((row) => row.textContent);
      expect(rows[0]).toMatch(/Connections that need action.*1/);
      expect(rows[1]).toMatch(
        /Transactions to review.*5.*Uncategorized\s*3.*Nubank\s*2/,
      );
      expect(rows[2]).toMatch(
        /Open reconciliation difference.*Reserva de emergência.*15\.00/,
      );
      expect(region).toHaveTextContent("3 items");
      expect(
        within(region)
          .getAllByRole("link")
          .map((link) => link.getAttribute("href")),
      ).toEqual(
        expect.arrayContaining([
          "/transactions?uncategorized=true",
          "/accounts/links",
          `/accounts/${reserveID}?tab=reconciliation`,
        ]),
      );
    });

    // FC17: a unit tax past its date and not recorded asks for the entry.
    it("lists a due unit tax of a fund", async () => {
      await renderApp("/", {
        fetch: api({
          "GET /api/v1/fixed-income-events": () =>
            json(200, {
              items: [
                {
                  account_id: reserveID,
                  instrument: "FUND1",
                  date: "2026-10-15",
                  kind: "unit_tax",
                  quantity: { amount: 1000000, currency: "FUND1" },
                  rate_missing: false,
                  state: "due",
                },
              ],
            }),
        }),
      });
      const region = await screen.findByRole("article", { name: "Attention" });

      expect(
        await within(region).findByText("Unit tax of FUND1 due"),
      ).toBeInTheDocument();
    });

    // FC19: one item per due event; the request reaches back as far as the 400 days of the range.
    it("lists a maturity left unrecorded for a year", async () => {
      await renderApp("/", {
        fetch: api({
          "GET /api/v1/fixed-income-events": (req) => {
            const from = new URL(req.url).searchParams.get("from");

            return json(200, {
              items:
                from === "2025-09-19"
                  ? [
                      {
                        account_id: reserveID,
                        instrument: "RF.251020.ABCDE",
                        date: "2025-10-20",
                        kind: "maturity",
                        quantity: {
                          amount: 1000000,
                          currency: "RF.251020.ABCDE",
                        },
                        gross: money(1000000),
                        rate_missing: false,
                        state: "due",
                      },
                    ]
                  : [],
            });
          },
        }),
      });
      const region = await screen.findByRole("article", { name: "Attention" });

      expect(
        await within(region).findByText(/RF\.251020\.ABCDE/),
      ).toBeInTheDocument();
    });

    it("puts an account's unconfirmed count on its difference row", async () => {
      await renderApp("/", {
        fetch: api({
          "GET /api/v1/transactions": uncategorized([]),
          [`GET /api/v1/accounts/${reserveID}/unconfirmed`]: () =>
            json(200, { items: [{}, {}] }),
          [`GET /api/v1/accounts/${reserveID}/reconciliation`]: () =>
            json(200, reconciliation),
        }),
      });
      const region = await screen.findByRole("article", { name: "Attention" });
      await waitFor(() => {
        expect(within(region).getAllByRole("listitem")).toHaveLength(1);
      });
      expect(region).toHaveTextContent(
        /Open reconciliation difference.*2 not confirmed by the bank.*15\.00/,
      );
    });

    it("leads a card's unconfirmed entries to their statement", async () => {
      await renderApp("/", {
        fetch: api({
          "GET /api/v1/transactions": uncategorized([]),
          [`GET /api/v1/accounts/${cardID}/unconfirmed`]: () =>
            json(200, {
              items: [
                {
                  transaction_id: "t1",
                  date: "2026-10-03",
                  amount: money(-10000),
                  description: "Loja",
                  statement_id: "s1",
                },
              ],
            }),
        }),
      });
      const region = await screen.findByRole("article", { name: "Attention" });
      const link = await within(region).findByRole("link", {
        name: /Itaú Visa/,
      });
      expect(link.getAttribute("href")).toBe(`/cards/${cardID}/statements/s1`);
    });

    // S247, S248
    it("notices a statement due soon and each budget over its amount", async () => {
      const unpaid = statement(closedStatementID, "2026-10", "closed", {
        due_date: "2026-11-12",
        unpaid: money(50000),
      });
      const paid = statement(openStatementID, "2026-11", "closed", {
        due_date: "2026-11-11",
      });
      await renderApp("/", {
        today: "2026-11-10",
        fetch: api({
          "GET /api/v1/transactions": uncategorized([]),
          [`GET /api/v1/accounts/${cardID}/statements`]: () =>
            json(200, { items: [unpaid, paid] }),
          "GET /api/v1/budgets": () => json(200, { items: [foodBudget] }),
          [`GET /api/v1/budgets/${foodBudget.id}/progress`]: () =>
            json(200, progressByBudget[foodBudget.id]?.["2026-11"]),
        }),
      });
      const region = await screen.findByRole("article", { name: "Attention" });
      await waitFor(() => {
        expect(within(region).getAllByRole("listitem")).toHaveLength(2);
      });
      const rows = within(region)
        .getAllByRole("listitem")
        .map((row) => row.textContent);
      expect(rows[0]).toMatch(
        new RegExp(
          `Statement Itaú Visa.*Due in 2 days · ${formatDate("2026-11-12", "en")}.*500\\.00`,
        ),
      );
      expect(rows[1]).toMatch(/over its amount.*\+.*%/);
      expect(
        within(region)
          .getAllByRole("link")
          .map((link) => link.getAttribute("href")),
      ).toEqual([
        `/cards/${cardID}/statements/${closedStatementID}`,
        `/planning/budgets/${foodBudget.id}?month=2026-11`,
      ]);
    });

    it("draws a statement past its due date as a block with a Pay link", async () => {
      const unpaid = statement(closedStatementID, "2026-10", "closed", {
        due_date: "2026-11-07",
        unpaid: money(50000),
      });
      await renderApp("/", {
        today: "2026-11-10",
        fetch: api({
          "GET /api/v1/transactions": uncategorized([]),
          [`GET /api/v1/accounts/${cardID}/statements`]: () =>
            json(200, { items: [unpaid] }),
        }),
      });
      const region = await screen.findByRole("article", { name: "Attention" });
      const pay = await within(region).findByRole("link", { name: "Pay" });
      expect(pay.getAttribute("href")).toBe(
        `/cards/${cardID}/statements/${closedStatementID}`,
      );
      expect(region).toHaveTextContent("Overdue by 3 days");
      expect(region).toHaveTextContent("500.00");
    });

    it("says that nothing needs attention", async () => {
      await renderApp("/", {
        fetch: api({ "GET /api/v1/transactions": uncategorized([]) }),
      });
      await waitFor(() => {
        expect(
          screen.getByRole("article", { name: "Goals" }),
        ).toHaveTextContent("No goals yet");
      });
      // The widget keeps its cell and says so (analytics design 5.2).
      await waitFor(() => {
        expect(block("Attention")).toHaveTextContent(
          catalogEn["overview.attention.empty"],
        );
      });
    });

    it("asks only the leaf accounts, since an account with sub-accounts has no records of its own", async () => {
      const groupID = "a1000000-0000-4000-8000-0000000000a1";
      const childID = "a1000000-0000-4000-8000-0000000000a2";
      const group = { ...accountFixtures[0], id: groupID, name: "Itaú" };
      const child = {
        ...accountFixtures[0],
        id: childID,
        name: "Itaú checking",
        parent_id: groupID,
      };
      await renderApp("/", {
        fetch: api({
          "GET /api/v1/accounts": () =>
            json(200, { items: [...accounts, group, child] }),
          "GET /api/v1/transactions": uncategorized([{}]),
          [`GET /api/v1/accounts/${groupID}/unconfirmed`]: () =>
            problem(422, "validation_failed"),
          [`GET /api/v1/accounts/${childID}/unconfirmed`]: () =>
            json(200, { items: [{}] }),
          [`GET /api/v1/accounts/${childID}/reconciliation`]: () =>
            json(200, {}),
        }),
      });
      const region = await screen.findByRole("article", { name: "Attention" });
      await waitFor(() => {
        expect(within(region).getAllByRole("listitem")).toHaveLength(1);
      });
      expect(
        within(region).queryByRole("button", { name: "Try again" }),
      ).toBeNull();
      expect(region).toHaveTextContent(
        /Transactions to review.*2.*Uncategorized\s*1.*Itaú checking\s*1/,
      );
    });

    it("fails alone when the connections cannot be read", async () => {
      await renderApp("/", {
        width: 800,
        fetch: api({
          "GET /api/v1/connections": () => problem(500, "internal_error"),
        }),
      });
      const region = await screen.findByRole("article", { name: "Attention" });
      await within(region).findByRole("button", { name: "Try again" });
      await waitFor(() => {
        expect(block("You own")).toHaveTextContent("2,205.00");
      });
    });
  });

  describe("desktop", () => {
    const projection = {
      [`GET /api/v1/accounts/${checkingID}/projection`]: () =>
        json(200, {
          opening: money(524055),
          points: [
            {
              date: "2026-10-25",
              occurrence_id: "o1",
              schedule_id: "e1000000-0000-4000-8000-000000000001",
              amount: money(-210000),
            },
          ],
        }),
    };

    it("leads with net worth, month result, month-end balance and committed", async () => {
      await renderApp("/", { fetch: api(projection) });
      const balance = await screen.findByRole("article", {
        name: "Month-end balance",
      });
      // The closed statement of 1,800.00 due on 25 October leaves the forecast (balance forecast
      // design, B1).
      await waitFor(() => {
        expect(balance).toHaveTextContent("1,340.55");
      });
      expect(block("Net worth")).toHaveTextContent("1,005.00");
      expect(block("Month result")).toHaveTextContent("975.00");
      expect(block("Month result")).toHaveTextContent(
        "R$1,000.00 came in and R$25.00 went out",
      );
      expect(block("Committed")).toHaveTextContent("3,000.00");
    });

    it("explains the month result and the month-end balance behind an About control", async () => {
      const user = userEvent.setup();
      await renderApp("/", { fetch: api(projection) });
      await screen.findByRole("article", { name: "Month-end balance" });

      for (const [name, key] of [
        ["Month result", "result"],
        ["Month-end balance", "balance"],
      ] as const) {
        await user.click(
          within(block(name)).getByRole("button", { name: `About ${name}` }),
        );

        expect(
          await screen.findByText(catalogEn[`overview.figures.${key}Help`]),
        ).toBeVisible();
        expect(
          screen.getByText(catalogEn[`overview.figures.${key}Formula`]),
        ).toBeVisible();
        expect(
          screen.getByText(catalogEn[`overview.figures.${key}Example`]),
        ).toBeVisible();

        await user.keyboard("{Escape}");
      }
    });

    it("S278: takes the card statement due this month out of the forecast on its due date", async () => {
      await renderApp("/", {
        fetch: api({
          [`GET /api/v1/accounts/${checkingID}/projection`]: () =>
            json(200, { opening: money(524055), points: [] }),
        }),
      });

      const balance = await screen.findByRole("article", {
        name: "Month-end balance",
      });

      await waitFor(() => {
        expect(balance).toHaveTextContent("3,440.55");
      });
      expect(balance).toHaveTextContent(
        "Lowest forecast balance: R$3,440.55 on Oct 25",
      );
    });

    it("forecasts the month on its last day, when the projection takes no end of today", async () => {
      const today = "2026-10-31";
      await renderApp("/", {
        today,
        fetch: api({
          [`GET /api/v1/accounts/${checkingID}/projection`]: (req) => {
            const to = new URL(req.url).searchParams.get("to") ?? "";
            if (to <= today) {
              return problem(422, "validation_failed");
            }

            return json(200, { opening: money(524055), points: [] });
          },
        }),
      });

      const balance = await screen.findByRole("article", {
        name: "Month-end balance",
      });

      // The closed statement of 1,800.00, overdue since 25 October, leaves the forecast today.
      await waitFor(() => {
        expect(balance).toHaveTextContent("3,440.55");
      });
    });

    it("draws the balance of the month as a chart", async () => {
      await renderApp("/", { fetch: api(projection) });
      expect(await screen.findByText("Balance of the month")).toBeVisible();
    });

    it("opens planning from the balance chart", async () => {
      await renderApp("/", { fetch: api(projection) });

      const widget = await screen.findByRole("article", {
        name: "Balance of the month",
      });

      expect(
        within(widget).getByRole("link", { name: "Open planning" }),
      ).toHaveAttribute("href", "/planning");
    });

    it("names each chart by its widget and draws no caption under the widget's title", async () => {
      await renderApp("/", { fetch: api(projection) });
      for (const name of ["Balance of the month", "Spending by category"]) {
        const widget = await screen.findByRole("article", { name });
        expect(
          await within(widget).findByRole("group", { name }),
        ).toBeVisible();
        expect(
          widget.querySelector('[data-ui="chart"] [data-part="title"]'),
        ).toBeNull();
      }
    });

    it("masks the figures in privacy mode", async () => {
      hideAmounts();
      const { container } = await renderApp("/", { fetch: api(projection) });
      await screen.findByText("Balance of the month");
      await waitFor(() => {
        for (const name of ["Net worth", "Month result", "Month-end balance"])
          expect(block(name)).toHaveTextContent("•");
      });
      expectNoAmounts(container, ["1,340.55", "1,005.00", "975.00"]);
    });

    it("joins every unconfirmed count in one review row and keeps no row limit", async () => {
      await renderApp("/", {
        fetch: api({
          "GET /api/v1/transactions": (req) =>
            new URL(req.url).searchParams.get("uncategorized") === "true"
              ? json(200, { items: [{}, {}, {}] })
              : json(200, { items: [] }),
          [`GET /api/v1/accounts/${checkingID}/unconfirmed`]: () =>
            json(200, { items: [{}, {}] }),
          [`GET /api/v1/accounts/${cardID}/unconfirmed`]: () =>
            json(200, { items: [{}] }),
          "GET /api/v1/connections": () =>
            json(200, { items: [{ ...connectionFixture, state: "failed" }] }),
          [`GET /api/v1/accounts/${reserveID}/reconciliation`]: () =>
            json(200, {
              open_difference: {
                assertion_id: "as1",
                date: "2026-10-15",
                difference: money(-1500),
              },
            }),
        }),
      });
      const region = await screen.findByRole("article", { name: "Attention" });
      await waitFor(() => {
        expect(within(region).getAllByRole("listitem")).toHaveLength(3);
      });
      expect(region).toHaveTextContent(/Transactions to review.*6/);
      expect(region).not.toHaveTextContent("more");
    });
  });
});

describe("OverviewPage links on a phone (ADR 027, S6)", () => {
  const desktopOnly =
    'a[href^="/planning"], a[href^="/goals"], a[href^="/reports"], a[href^="/categories"], a[href^="/accounts/links"]';

  it("draws no link to a desktop-only destination below 600 px", async () => {
    await renderApp("/", { fetch: api(), width: 390 });
    await screen.findByRole("article", { name: "Net worth" });

    expect(document.querySelectorAll(desktopOnly)).toHaveLength(0);
  });

  it("keeps those links on the desk", async () => {
    await renderApp("/", { fetch: api(), width: 1280 });
    await screen.findByRole("article", { name: "Net worth" });

    expect(document.querySelectorAll(desktopOnly).length).toBeGreaterThan(0);
  });
});

// jsdom lays nothing out, so the dashboard grid reads a width of 0 and stays in its expanded class;
// the grid reads its own clientWidth once it mounts.
function measureGrid(width: number) {
  const spy = vi
    .spyOn(HTMLElement.prototype, "clientWidth", "get")
    .mockImplementation(function (this: HTMLElement) {
      return this.dataset.ui === "dashboard-grid" ? width : 0;
    });

  onTestFinished(() => {
    spy.mockRestore();
  });
}
