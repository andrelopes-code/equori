import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import { formatMonthTitle } from "@/i18n/format";
import { money } from "@/testing/account-api";
import {
  budgetApi,
  food,
  foodBudget,
  fuel,
  progressByBudget,
} from "@/testing/budget-api";
import { json, problem } from "@/testing/fake-api";
import { moneyValue } from "@/testing/money-value";
import { renderApp } from "@/testing/render-app";

async function pick(label: string, text: string) {
  const input = screen.getByRole("combobox", { name: label });
  await userEvent.click(input);
  await userEvent.type(input, text);
  await waitFor(() => {
    expect(screen.getAllByRole("option").length).toBeGreaterThan(0);
  });
  await userEvent.keyboard("{ArrowDown}{Enter}");
  // The keys wait for the answer to the typed text; the choice lands with it.
  await waitFor(() => {
    expect(screen.queryByRole("listbox")).toBeNull();
  });
}

async function fill(category: string, amount: string) {
  await userEvent.type(
    await screen.findByRole("textbox", { name: catalogEn["budget.amount"] }),
    amount,
  );
  await pick(catalogEn["budget.category"], category);
}

describe("Budget form", () => {
  // Help catalog spec, HC3: the form links the page that describes it.
  it("links its help page from the header", async () => {
    await renderApp("/planning/budgets/new", { fetch: budgetApi({}) });

    const link = await screen.findByRole("link", {
      name: catalogEn["help.screen"],
    });

    expect(link.getAttribute("href")).toBe("/help/create-budget");
  });

  it("creates a budget from the current month and opens it", async () => {
    const sent: unknown[] = [];
    const { router } = await renderApp("/planning/budgets/new", {
      fetch: budgetApi({
        "POST /api/v1/budgets": async (req) => {
          sent.push(await req.json());
          return json(201, { ...foodBudget, category_id: fuel.id });
        },
      }),
    });
    await fill("Fuel", "40000");
    await userEvent.click(
      screen.getByRole("checkbox", { name: catalogEn["budget.rollover"] }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["budget.create"] }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/planning/budgets/${foodBudget.id}`,
      );
    });
    expect(sent).toEqual([
      {
        category_id: fuel.id,
        amount: money(40000),
        effective_from: "2026-10",
        rollover: true,
      },
    ]);
  });

  it("opens the existing budget when the category has one (budget_exists)", async () => {
    const { router } = await renderApp("/planning/budgets/new", {
      fetch: budgetApi({
        "POST /api/v1/budgets": () => problem(409, "budget_exists"),
      }),
    });
    await fill("Food", "100000");
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["budget.create"] }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/planning/budgets/${foodBudget.id}`,
      );
    });
  });
});

describe("Budget form prefill", () => {
  it("starts from the category the month view asked to budget", async () => {
    const sent: unknown[] = [];
    await renderApp(`/planning/budgets/new?category=${fuel.id}`, {
      fetch: budgetApi({
        "POST /api/v1/budgets": async (req) => {
          sent.push(await req.json());
          return json(201, foodBudget);
        },
      }),
    });
    await userEvent.type(
      await screen.findByRole("textbox", { name: catalogEn["budget.amount"] }),
      "40000",
    );
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["budget.create"] }),
    );
    await waitFor(() => {
      expect(sent).toEqual([
        {
          category_id: fuel.id,
          amount: money(40000),
          effective_from: "2026-10",
          rollover: false,
        },
      ]);
    });
  });
});

describe("Budget page", () => {
  const page = `/planning/budgets/${foodBudget.id}?month=2026-11`;

  it("shows the figures of the month the page reads", async () => {
    await renderApp(page, { fetch: budgetApi() });
    const figures = await screen.findByRole("region", {
      name: catalogEn["budget.monthFigures"],
    });
    for (const amount of ["R$1,800.00", "R$300.00", "R$2,300.00", "R$−200.00"])
      expect(
        await within(figures).findByText(moneyValue(amount)),
      ).toBeInTheDocument();
  });

  it("lists the amounts by month", async () => {
    await renderApp(page, { fetch: budgetApi() });
    const table = await screen.findByRole("table", {
      name: catalogEn["budget.amounts"],
    });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      `${formatMonthTitle("2026-10", "en")}R$1,800.00`,
      `${formatMonthTitle("2026-12", "en")}R$2,000.00`,
    ]);
  });

  // Budget end E17: an end reads "Ended" in place of an amount.
  it("lists an end in place of an amount", async () => {
    const ended = {
      ...foodBudget,
      amounts: [
        { effective_from: "2026-10", amount: money(180000), ended: false },
        { effective_from: "2026-12", amount: money(0), ended: true },
      ],
    };
    await renderApp(page, {
      fetch: budgetApi({
        [`GET /api/v1/budgets/${foodBudget.id}`]: () => json(200, ended),
      }),
    });
    const table = await screen.findByRole("table", {
      name: catalogEn["budget.amounts"],
    });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      `${formatMonthTitle("2026-10", "en")}R$1,800.00`,
      `${formatMonthTitle("2026-12", "en")}${catalogEn["budget.ended"]}`,
    ]);
  });

  it("changes the amount from the month chosen in the dialog", async () => {
    const sent: unknown[] = [];
    await renderApp(page, {
      fetch: budgetApi({
        [`POST /api/v1/budgets/${foodBudget.id}/amounts`]: async (req) => {
          sent.push(await req.json());
          return json(201, foodBudget);
        },
      }),
    });
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["budget.changeAmount"],
      }),
    );
    const dialog = await screen.findByRole("dialog");
    const amount = within(dialog).getByRole("textbox", {
      name: catalogEn["budget.amount"],
    });
    expect(amount).toHaveValue("1,800.00");
    await userEvent.click(
      within(dialog).getByRole("button", { name: catalogEn["month.next"] }),
    );
    expect(amount).toHaveValue("2,000.00");
    expect(
      within(dialog).getByText("The amount applies from Dec/2026 on"),
    ).toBeVisible();
    await userEvent.clear(amount);
    await userEvent.type(amount, "210000");
    await userEvent.click(
      within(dialog).getByRole("button", { name: catalogEn["budget.save"] }),
    );
    await waitFor(() => {
      expect(sent).toEqual([
        { effective_from: "2026-12", amount: money(210000) },
      ]);
    });
  });

  it("charts planned against spent from the first month up to the chosen one", async () => {
    const months: string[] = [];
    await renderApp(page, {
      fetch: budgetApi({
        [`GET /api/v1/budgets/${foodBudget.id}/progress`]: (req) => {
          const month = new URL(req.url).searchParams.get("month") ?? "";
          months.push(month);
          return json(200, progressByBudget[foodBudget.id]?.[month]);
        },
      }),
    });
    await screen.findByText(catalogEn["budget.chart"]);
    await waitFor(() => {
      expect([...new Set(months)].sort()).toEqual(["2026-10", "2026-11"]);
    });
  });

  it("links to the transactions of the category in the month", async () => {
    await renderApp(page, { fetch: budgetApi() });
    const link = await screen.findByRole("link", {
      name: catalogEn["budget.transactions"].replace(
        "{month}",
        formatMonthTitle("2026-11", "en"),
      ),
    });
    expect(link).toHaveAttribute(
      "href",
      `/transactions?account_id=${food.id}&from=2026-11-01&to=2026-11-30`,
    );
  });

  it("deletes the budget from its page and returns to the month (S144)", async () => {
    const deleted: string[] = [];
    const { router } = await renderApp(page, {
      fetch: budgetApi({
        [`DELETE /api/v1/budgets/${foodBudget.id}`]: () => {
          deleted.push(foodBudget.id);
          return new Response(null, { status: 204 });
        },
      }),
    });
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["budget.more"],
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: catalogEn["budget.delete"] }),
    );
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: catalogEn["budget.delete"] }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/planning");
    });
    expect(deleted).toEqual([foodBudget.id]);
    expect(router.state.location.search).toEqual({
      tab: "budgets",
      month: "2026-11",
    });
  });
});
