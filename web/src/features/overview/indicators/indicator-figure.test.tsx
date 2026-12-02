import { DashboardGrid } from "@slotted/react/dashboard-grid";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { indicatorFigures } from "@/features/overview/indicators/indicator-figures";
import { catalogEn } from "@/i18n/catalog.en";
import { fakeApi, json } from "@/testing/fake-api";
import { expectNoAmounts, hideAmounts } from "@/testing/privacy";
import { renderWithRouter } from "@/testing/render-app";
import { indicatorsFixture, reportApiRoutes } from "@/testing/report-api";

type Fixture = ReturnType<typeof indicatorsFixture>;

function Indicators() {
  return (
    <DashboardGrid aria-label="Overview blocks">
      {indicatorFigures("2026-10", (key) => catalogEn[key])}
    </DashboardGrid>
  );
}

function renderBlock(fixture: Fixture = indicatorsFixture()) {
  return renderWithRouter(<Indicators />, {
    path: "/",
    fetch: fakeApi({
      ...reportApiRoutes(),
      "GET /api/v1/reports/indicators": () => json(200, fixture),
    }),
  });
}

describe("indicator figures", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("S154: shows the four indicators of the month", async () => {
    renderBlock();
    expect(await screen.findByText("43.00%")).toBeInTheDocument();
    expect(screen.getByText("6.7 months")).toBeInTheDocument();
    expect(screen.getByText("1.00%")).toBeInTheDocument();
    expect(screen.getByText("25.00%")).toBeInTheDocument();
    expect(
      screen.getAllByText(
        catalogEn["overview.indicators.savingsNote"]
          .replace("{month}", "September")
          .replace("{mean}", "46.50%"),
      ).length,
    ).toBeGreaterThan(0);
  });

  it("opens the indicators tab on the month of the figure", async () => {
    renderBlock();

    await screen.findByText("43.00%");

    const links = screen.getAllByRole("link", {
      name: catalogEn["overview.indicators.open"],
    });

    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/reports?tab=indicators&month=2026-09",
      "/reports?tab=indicators&month=2026-10",
      "/reports?tab=indicators&month=2026-10",
      "/reports?tab=indicators&month=2026-10",
    ]);
  });

  it("reads the savings rate of the last complete month and names it", async () => {
    const asked: string[] = [];
    renderWithRouter(<Indicators />, {
      path: "/",
      fetch: fakeApi({
        ...reportApiRoutes(),
        "GET /api/v1/reports/indicators": (req) => {
          const month = new URL(req.url).searchParams.get("month") ?? "";
          asked.push(month);
          return json(
            200,
            month === "2026-09"
              ? indicatorsFixture({ savings_rate: { bp: 5569 } })
              : indicatorsFixture({ savings_rate: { bp: 10000 } }),
          );
        },
      }),
    });

    const savings = await screen.findByRole("article", {
      name: "Savings rate",
    });

    expect(await within(savings).findByText("55.69%")).toBeInTheDocument();
    expect(savings).toHaveTextContent("September · 12-month mean: 46.50%");
    expect(screen.queryByText("100.00%")).toBeNull();
    expect(asked).toEqual(expect.arrayContaining(["2026-09", "2026-10"]));
  });

  it("names each indicator widget by the ratio it shows", async () => {
    renderBlock();

    await screen.findByText("43.00%");

    for (const name of [
      "Savings rate",
      "Liquidity",
      "Committed income",
      "Debt to income",
    ]) {
      expect(screen.getByRole("article", { name })).toBeInTheDocument();
    }
  });

  it("explains each indicator with its formula and an example behind an About control, and keeps the note to its inputs", async () => {
    const user = userEvent.setup();
    renderBlock();

    await screen.findByText("43.00%");

    for (const [name, key] of [
      ["Savings rate", "savings"],
      ["Liquidity", "reserve"],
      ["Committed income", "committed"],
      ["Debt to income", "debt"],
    ] as const) {
      const help = catalogEn[`overview.indicators.${key}Help`];
      const widget = screen.getByRole("article", { name });

      expect(widget).not.toHaveTextContent(help);

      await user.click(
        within(widget).getByRole("button", { name: `About ${name}` }),
      );

      expect(await screen.findByText(help)).toBeVisible();
      expect(
        screen.getByText(catalogEn[`overview.indicators.${key}Formula`]),
      ).toBeVisible();
      expect(
        screen.getByText(catalogEn[`overview.indicators.${key}Example`]),
      ).toBeVisible();

      await user.keyboard("{Escape}");
    }
  });

  it("draws the 12 months of an indicator that holds two values or more", async () => {
    renderBlock();

    await screen.findByText("43.00%");

    expect(
      screen.getByRole("img", {
        name: /^Savings rate by month: 43\.00%/,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /^Liquidity/ })).toBeNull();
  });

  it("states why an indicator has no value", async () => {
    renderBlock(indicatorsFixture({ liquidity: { reason: "no_expense" } }));
    expect(
      (
        await screen.findAllByText(
          catalogEn["overview.indicators.reason.no_expense"],
        )
      ).length,
    ).toBeGreaterThan(0);
  });

  it("reads no debt payments without liabilities", async () => {
    const zero = { amount: 0, currency: "BRL" };
    renderBlock(indicatorsFixture({ liabilities: zero, debt_service: zero }));
    await screen.findByText("43.00%");
    const debt = screen.getByRole("article", {
      name: catalogEn["overview.indicators.debt"],
    });
    expect(debt).toHaveTextContent(catalogEn["overview.indicators.noDebt"]);
    expect(debt).not.toHaveTextContent("%");
  });

  it("reads no loan or financing when the liabilities are card statements", async () => {
    renderBlock(
      indicatorsFixture({ debt_service: { amount: 0, currency: "BRL" } }),
    );
    await screen.findByText("43.00%");
    const debt = screen.getByRole("article", {
      name: catalogEn["overview.indicators.debt"],
    });

    await within(debt).findAllByText(catalogEn["overview.indicators.noDebt"]);

    expect(debt).not.toHaveTextContent("%");
  });

  it("reads debt to income on a book with an open loan and no payment", async () => {
    renderWithRouter(<Indicators />, {
      path: "/",
      fetch: fakeApi({
        ...reportApiRoutes(),
        "GET /api/v1/accounts": () =>
          json(200, {
            items: [
              {
                id: "77777777-7777-4777-8777-777777777777",
                name: "Car loan",
                class: "liability",
                kind: "loan",
                currency: "BRL",
                opened_on: "2026-01-01",
              },
            ],
          }),
        "GET /api/v1/reports/indicators": () =>
          json(
            200,
            indicatorsFixture({
              debt_service: { amount: 0, currency: "BRL" },
              debt_service_share: { bp: 0 },
            }),
          ),
      }),
    });
    await screen.findByText("43.00%");
    const debt = screen.getByRole("article", {
      name: catalogEn["overview.indicators.debt"],
    });

    expect(await within(debt).findByText("0.00%")).toBeInTheDocument();
  });

  it("masks amounts and keeps ratios in privacy mode", async () => {
    hideAmounts();
    const { container } = renderBlock();
    await screen.findByText("43.00%");
    const amounts = document.createElement("div");
    amounts.innerHTML = container.innerHTML.replace(/[\d.,]+\s?%/g, "");
    expectNoAmounts(amounts, ["17,900.00", "2,675.00"]);
  });
});
