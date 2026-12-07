import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { catalogPtBR } from "@/i18n/catalog.pt-BR";
import { json } from "@/testing/fake-api";
import { brl } from "@/testing/investment-api";
import { portfolioApi } from "@/testing/portfolio-api";
import { expectNoAmounts, hideAmounts } from "@/testing/privacy";
import { renderApp } from "@/testing/render-app";

const cls = (
  name: string,
  target: number,
  value: number,
  share: number,
  after?: number,
  amount?: number,
) => ({
  name,
  target_bp: target,
  questions: [],
  question_ideals: false,
  question_facts: [],
  question_limits: [],
  question_effects: [],
  question_reviews: [],
  held: false,
  rules: [],
  matched: [],
  value: brl(value),
  share_bp: share,
  ...(after === undefined ? {} : { after_share_bp: after }),
  ...(amount === undefined ? {} : { amount: brl(amount) }),
  members: [],
});

// S400: a contribution of 4,000.00 raises the domestic and foreign stocks (CN14, CN15).
const saved = {
  status: "complete",
  amount: brl(400000),
  total: brl(1800000),
  drift_bp: 1777,
  classes: [
    cls("Renda fixa", 4000, 1000000, 5555),
    cls("Ações Brasil", 2000, 300000, 1666),
    cls("Ações exterior", 2000, 100000, 557),
    cls("FIIs", 2000, 400000, 2222),
  ],
  outside: [],
  missing: [],
  revision: 1,
  holds_ignored: false,
};

const preview = {
  ...saved,
  total_after: brl(2200000),
  drift_after_bp: 545,
  classes: [
    cls("Renda fixa", 4000, 1000000, 5555, 4545, 0),
    cls("Ações Brasil", 2000, 300000, 1666, 1818, 100000),
    cls("Ações exterior", 2000, 100000, 557, 1818, 300000),
    cls("FIIs", 2000, 400000, 2222, 1819, 0),
  ],
};

const api = () =>
  portfolioApi({
    "GET /api/v1/contribution-plan": () => json(200, saved),
    "POST /api/v1/contribution-plan/preview": () => json(200, preview),
  });

const text = (node: Element) =>
  node.textContent.replaceAll(String.fromCharCode(160), " ");

const planList = () =>
  screen.findByRole("list", { name: catalogPtBR["contributionPlan.ideal"] });

const rowOf = (list: HTMLElement, name: string) =>
  within(list)
    .getAllByRole("listitem")
    .find((row) => text(row).startsWith(name)) ?? document.body;

describe("Contribution plan page", () => {
  afterEach(() => {
    localStorage.removeItem("equori.locale");
    localStorage.removeItem("equori.privacy");
  });

  async function open() {
    localStorage.setItem(
      "equori.locale",
      JSON.stringify({ language: "pt", region: "BR" }),
    );
    await renderApp("/portfolio/contribution-plan", { fetch: api() });
  }

  // Help catalog spec, HC3: the screen links the page that describes it.
  it("links its help page from the header", async () => {
    await open();

    const link = await screen.findByRole("link", {
      name: catalogPtBR["help.screen"],
    });

    expect(link.getAttribute("href")).toBe("/help/contribution-plan");
  });

  // CN20: the amount field offers what the month plan already sends to the brokerage.
  it("CN20: offers the amount the month plan sends to the brokerage", async () => {
    localStorage.setItem(
      "equori.locale",
      JSON.stringify({ language: "pt", region: "BR" }),
    );
    await renderApp("/portfolio/contribution-plan", {
      fetch: portfolioApi({
        "GET /api/v1/contribution-plan": () => json(200, saved),
        "POST /api/v1/contribution-plan/preview": () => json(200, preview),
        "GET /api/v1/budget-plan": () =>
          json(200, {
            savings_brokerage: brl(100000),
            goal_deposits_brokerage: brl(50000),
          }),
      }),
    });

    const use = await screen.findByRole("button", {
      name: /^Usar R\$\s1\.500,00$/u,
    });
    expect(
      screen.getByText(/R\$\s1\.000,00 de poupança agendada/u),
    ).toBeVisible();

    await userEvent.click(use);

    await waitFor(() => {
      expect(
        screen.getByRole("textbox", {
          name: catalogPtBR["contributionPlan.amount"],
        }),
      ).toHaveValue("1.500,00");
    });
  });

  it("S400: writes what each group receives in words, never a dash", async () => {
    await open();
    const list = await planList();

    await waitFor(() => {
      expect(rowOf(list, "Ações Brasil")).toHaveTextContent(
        "recebe R$ 1.000,00",
      );
    });
    expect(rowOf(list, "Ações exterior")).toHaveTextContent(
      "recebe R$ 3.000,00",
    );
    expect(rowOf(list, "Renda fixa")).toHaveTextContent("não recebe neste mês");
    expect(rowOf(list, "FIIs")).toHaveTextContent("não recebe neste mês");
    expect(list).not.toHaveTextContent("—");
    expect(await screen.findByRole("textbox", { name: "Aporte" })).toHaveValue(
      "4.000,00",
    );
  });

  it("names the three shares of a group on its bar", async () => {
    await open();

    expect(
      await screen.findByRole("img", {
        name: "Ações exterior: hoje 5,6%, depois do aporte 18%, ideal 20%",
      }),
    ).toBeInTheDocument();
  });

  it("explains the screen and keeps the three steps collapsed", async () => {
    await open();

    expect(
      await screen.findByText(catalogPtBR["contributionPlan.intro"]),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: catalogPtBR["contributionPlan.how"],
        expanded: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Editar grupos e ideais" }),
    ).toBeInTheDocument();
  });

  it("asks for the amount when the plan has none", async () => {
    localStorage.setItem(
      "equori.locale",
      JSON.stringify({ language: "pt", region: "BR" }),
    );
    const withoutAmount = structuredClone(saved) as Partial<typeof saved>;
    delete withoutAmount.amount;
    await renderApp("/portfolio/contribution-plan", {
      fetch: portfolioApi({
        "GET /api/v1/contribution-plan": () => json(200, withoutAmount),
      }),
    });

    expect(
      await screen.findByText(catalogPtBR["contributionPlan.verdictNoAmount"]),
    ).toBeInTheDocument();
    const list = screen.getByRole("list", {
      name: catalogPtBR["contributionPlan.list.assets"],
    });
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
    expect(
      screen.queryByRole("button", { name: "Copiar lista" }),
    ).not.toBeInTheDocument();
  });

  it("lists the purchases by amount and masks them in privacy mode", async () => {
    await open();
    const list = await screen.findByRole("list", {
      name: catalogPtBR["contributionPlan.list.buy"],
    });

    expect(within(list).getAllByRole("listitem").map(text)).toEqual([
      // Groups without assets are bought by value; 3.000 and 1.000 of a 4.000 contribution.
      "Ações exterioraplicação por valorR$ 3.000,0075%",
      "Ações Brasilaplicação por valorR$ 1.000,0025%",
    ]);
    // The assets with no purchase stay folded under their count until the reader opens them.
    const fold = screen.getByRole("button", {
      name: (name) =>
        name.startsWith(catalogPtBR["contributionPlan.list.none"]),
    });
    expect(fold).toHaveAttribute("aria-expanded", "false");
    // The count stands apart from the title, in words, not as a digit glued to it.
    expect(within(fold).getByText("2 itens")).toBeInTheDocument();
    expect(
      screen.queryByRole("list", {
        name: catalogPtBR["contributionPlan.list.none"],
      }),
    ).not.toBeInTheDocument();
    await userEvent.click(fold);
    const none = screen.getByRole("list", {
      name: catalogPtBR["contributionPlan.list.none"],
    });
    expect(within(none).getAllByRole("listitem").map(text)).toEqual([
      "Renda fixajá no ideal",
      "FIIsjá no ideal",
    ]);
    expect(screen.getByRole("button", { name: "Copiar lista" })).toBeEnabled();
  });

  it("hides every amount and disables the copy in privacy mode", async () => {
    hideAmounts();
    await open();
    const table = await planList();

    await within(table).findByText("Ações Brasil");
    expect(screen.getByRole("button", { name: "Copiar lista" })).toBeDisabled();
    expectNoAmounts(table, ["1.000,00", "3.000,00"]);
    expectNoAmounts(
      await screen.findByRole("list", {
        name: catalogPtBR["contributionPlan.list.buy"],
      }),
      ["1.000,00", "3.000,00"],
    );
  });

  it("names the page with the portfolio heading and links the summary tab", async () => {
    await open();
    await planList();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: catalogPtBR["nav.portfolio"],
      }),
    ).toBeInTheDocument();
    const list = screen.getByRole("tablist", {
      name: catalogPtBR["portfolio.tabs.label"],
    });

    expect(
      within(list).getByRole("tab", {
        name: catalogPtBR["portfolio.tabs.contributions"],
      }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      within(list).getByRole("tab", {
        name: catalogPtBR["portfolio.tabs.results"],
      }),
    ).toHaveAttribute("href", "/portfolio");
  });

  it("points the expander at a row of the class's members", async () => {
    const user = userEvent.setup();
    const withMembers = {
      ...saved,
      amount: undefined,
      classes: [
        {
          ...cls("Ações Brasil", 10000, 300000, 10000),
          members: [
            {
              instrument: "PETR4",
              value: brl(300000),
              share_bp: 10000,
              target_bp: 10000,
            },
          ],
        },
      ],
    };
    localStorage.setItem(
      "equori.locale",
      JSON.stringify({ language: "pt", region: "BR" }),
    );
    await renderApp("/portfolio/contribution-plan", {
      fetch: portfolioApi({
        "GET /api/v1/contribution-plan": () => json(200, withMembers),
      }),
    });
    const table = await planList();

    await user.click(
      await within(table).findByRole("button", { expanded: false }),
    );

    const button = await within(table).findByRole("button", { expanded: true });
    const id = button.getAttribute("aria-controls") ?? "";
    expect(document.getElementById(id)).toHaveTextContent("PETR4");
  });

  it("offers a retry when the plan fails to load", async () => {
    let failing = true;
    const fetch = portfolioApi({
      "GET /api/v1/contribution-plan": () =>
        failing
          ? json(500, { type: "about:blank", title: "boom", status: 500 })
          : json(200, saved),
    });
    localStorage.setItem(
      "equori.locale",
      JSON.stringify({ language: "pt", region: "BR" }),
    );
    await renderApp("/portfolio/contribution-plan", { fetch });

    expect(
      await screen.findByText(catalogPtBR["contributionPlan.loadFailed"]),
    ).toBeInTheDocument();
    failing = false;
    fireEvent.click(
      screen.getByRole("button", {
        name: catalogPtBR["contributionPlan.retry"],
      }),
    );

    expect(await planList()).toBeInTheDocument();
  });

  it("says so when the list cannot be copied", async () => {
    vi.stubGlobal("isSecureContext", true);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });
    try {
      await open();
      fireEvent.click(
        await screen.findByRole("button", { name: "Copiar lista" }),
      );

      expect(
        await screen.findByText(catalogPtBR["contributionPlan.copyFailed"]),
      ).toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(navigator, "clipboard");
      vi.unstubAllGlobals();
    }
  });

  it("writes the placeholder in the class selector of a position outside the plan", async () => {
    localStorage.setItem(
      "equori.locale",
      JSON.stringify({ language: "pt", region: "BR" }),
    );
    const fetch = portfolioApi({
      "GET /api/v1/contribution-plan": () =>
        json(200, {
          ...saved,
          outside: [{ instrument: "PETR4", value: brl(100000) }],
        }),
      "POST /api/v1/contribution-plan/preview": () => json(200, preview),
    });
    await renderApp("/portfolio/contribution-plan", { fetch });

    await waitFor(() => {
      expect(
        screen.getByText(catalogPtBR["contributionPlan.chooseClass"]),
      ).toBeInTheDocument();
    });
  });

  it("C2: states the missing price of a position outside the plan in words", async () => {
    localStorage.setItem(
      "equori.locale",
      JSON.stringify({ language: "pt", region: "BR" }),
    );
    const fetch = portfolioApi({
      "GET /api/v1/contribution-plan": () =>
        json(200, { ...saved, outside: [{ instrument: "PETR4" }] }),
      "POST /api/v1/contribution-plan/preview": () =>
        json(200, { ...preview, outside: [{ instrument: "PETR4" }] }),
    });
    await renderApp("/portfolio/contribution-plan", { fetch });

    await waitFor(() => {
      expect(
        within(outsideSection()).getByText(
          catalogPtBR["contributionPlan.noPrice"],
        ),
      ).toBeInTheDocument();
    });
  });

  it("names an instrument outside the plan and shows its code at the end", async () => {
    localStorage.setItem(
      "equori.locale",
      JSON.stringify({ language: "pt", region: "BR" }),
    );
    const fetch = portfolioApi({
      "GET /api/v1/instruments": () =>
        json(200, {
          items: [
            { code: "BTCBRL", type: "crypto", scale: 8, name: "Bitcoin" },
          ],
        }),
      "GET /api/v1/contribution-plan": () =>
        json(200, {
          ...saved,
          outside: [{ instrument: "BTCBRL", value: brl(100000) }],
        }),
      "POST /api/v1/contribution-plan/preview": () =>
        json(200, {
          ...preview,
          outside: [{ instrument: "BTCBRL", value: brl(100000) }],
        }),
    });
    await renderApp("/portfolio/contribution-plan", { fetch });

    await waitFor(() => {
      expect(within(outsideSection()).getByText("Bitcoin")).toBeInTheDocument();
      expect(within(outsideSection()).getByText("BTCBRL")).toBeInTheDocument();
    });
  });

  it("keys each position outside the plan by its reference, not by its name", async () => {
    localStorage.setItem(
      "equori.locale",
      JSON.stringify({ language: "pt", region: "BR" }),
    );
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const fetch = portfolioApi({
      "GET /api/v1/contribution-plan": () =>
        json(200, {
          ...saved,
          outside: [
            { account_id: "unknown-a", value: brl(100000) },
            { account_id: "unknown-b", value: brl(200000) },
          ],
        }),
      "POST /api/v1/contribution-plan/preview": () => json(200, preview),
    });
    try {
      await renderApp("/portfolio/contribution-plan", { fetch });

      await waitFor(() => {
        expect(
          screen.getAllByText(catalogPtBR["contributionPlan.chooseClass"]),
        ).toHaveLength(2);
      });

      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });
});

function outsideSection() {
  return screen.getByRole("region", {
    name: catalogPtBR["contributionPlan.outside"],
  });
}
