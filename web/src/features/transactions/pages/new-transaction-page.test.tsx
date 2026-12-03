import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import { chooseAccount } from "@/testing/account-choice";
import { chooseEntryKind } from "@/testing/entry-kind";
import { fakeApi, json, problem } from "@/testing/fake-api";
import { brokerID, cashID, investmentApi } from "@/testing/investment-api";
import { optionalName } from "@/testing/optional-name";
import { renderApp } from "@/testing/render-app";
import {
  accounts,
  checkingID,
  foodID,
  payeeID,
  savingsID,
  sharedRoutes,
  transactionFixture,
} from "@/testing/transaction-api";

const money = (amount: number) => ({ amount, currency: "BRL" });

function api(
  sent: unknown[],
  answer: () => Response = () => json(201, transactionFixture()),
) {
  return fakeApi({
    ...sharedRoutes,
    "POST /api/v1/transactions": async (req) => {
      sent.push(await req.json());
      return answer();
    },
  });
}

async function pick(label: string | RegExp, text: string) {
  const input = screen.getByRole("combobox", { name: label });
  await userEvent.click(input);
  await userEvent.type(input, text);
  await waitFor(() => {
    expect(screen.getAllByRole("option").length).toBeGreaterThan(0);
  });
  await userEvent.keyboard("{ArrowDown}{Enter}");
  // The keys wait for the answer to the typed text; the choice lands with it.
  await waitFor(() => {
    expect(input).toHaveAttribute("aria-expanded", "false");
  });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("NewTransactionPage", () => {
  // Owner review 2026-10-22: on a phone the footer stacked its three actions and took a fifth of
  // the screen. It holds one row: Save, and a menu with Discard and Save another.
  it("keeps the phone's footer to Save and a menu of the other actions", async () => {
    await renderApp("/transactions/new", { width: 390, fetch: api([]) });
    const save = await screen.findByRole("button", {
      name: catalogEn["entry.save"],
    });
    const bar = save.closest('[data-ui="action-bar"]');
    if (!(bar instanceof HTMLElement)) throw new Error("no action bar");
    expect(
      within(bar).queryByRole("button", {
        name: catalogEn["entry.saveAnother"],
      }),
    ).toBeNull();
    await userEvent.click(
      within(bar).getByRole("button", { name: catalogEn["entry.moreActions"] }),
    );
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual([catalogEn["entry.discard"], catalogEn["entry.saveAnother"]]);
  });

  // Help catalog spec, HC3: the screen links the page that describes it.
  it("links its help page from the header", async () => {
    await renderApp("/transactions/new", { fetch: api([]) });

    const link = await screen.findByRole("link", {
      name: catalogEn["help.screen"],
    });

    expect(link.getAttribute("href")).toBe("/help/record-transaction");
  });

  // Spec 2026-11-21-mobile-entry-forms, MF1: on a phone the header's links stay on the title row
  // in a toolbar that folds into a menu what does not fit.
  it("holds its header links in one toolbar", async () => {
    await renderApp("/transactions/new", { width: 390, fetch: api([]) });

    const toolbar = await screen.findByRole("toolbar", {
      name: catalogEn["header.actions"],
    });

    expect(
      within(toolbar).getByRole("link", { name: catalogEn["capture.useText"] }),
    ).toHaveAttribute("href", "/transactions/capture");
    expect(
      within(toolbar).getByRole("link", { name: catalogEn["help.screen"] }),
    ).toHaveAttribute("href", "/help/record-transaction");
  });

  it("records an expense and returns to the list", async () => {
    const sent: unknown[] = [];
    const { router } = await renderApp("/transactions/new", {
      fetch: api(sent),
    });
    const amount = await screen.findByRole("textbox", {
      name: catalogEn["entry.amount"],
    });
    await userEvent.type(amount, "12000");
    await chooseAccount(catalogEn["entry.payWith"], "Itau");
    await pick(catalogEn["category.label"], "Mercado");
    await pick(optionalName(catalogEn["facts.payee"]), "Padaria");
    await userEvent.type(
      screen.getByRole("textbox", {
        name: optionalName(catalogEn["facts.description"]),
      }),
      "Weekly shop",
    );
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );
    await waitFor(() => {
      expect(sent).toEqual([
        {
          date: "2026-10-17",
          description: "Weekly shop",
          payee_id: payeeID,
          postings: [
            { account_id: checkingID, amount: money(-12000) },
            { account_id: foodID, amount: money(12000) },
          ],
        },
      ]);
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/transactions");
    });
  });

  // A136: a card purchase 3 days before the closing date may land on the next statement; the
  // owner who knows it chooses that one, and the request names it.
  it("records a card purchase on the statement the owner chose", async () => {
    const cardID = "c0000000-0000-4000-8000-000000000001";
    const sent: unknown[] = [];
    await renderApp("/transactions/new", {
      fetch: fakeApi({
        ...sharedRoutes,
        "GET /api/v1/accounts": () =>
          json(200, {
            items: [
              ...accounts,
              {
                id: cardID,
                name: "Nubank Gold",
                class: "liability",
                kind: "credit_card",
                currency: "BRL",
              },
            ],
          }),
        [`GET /api/v1/accounts/${cardID}/statement-placement`]: () =>
          json(200, {
            reference: "2026-11",
            closing_date: "2026-10-20",
            due_date: "2026-10-27",
          }),
        "POST /api/v1/transactions": async (req) => {
          sent.push(await req.json());
          return json(201, transactionFixture());
        },
      }),
    });
    await userEvent.type(
      await screen.findByRole("textbox", { name: catalogEn["entry.amount"] }),
      "713",
    );
    await chooseAccount(catalogEn["entry.payWith"], "Nubank Gold");
    await pick(catalogEn["category.label"], "Mercado");

    await userEvent.click(
      await screen.findByRole("combobox", {
        name: catalogEn["entry.statement"],
      }),
    );
    await userEvent.click(
      await screen.findByRole("option", { name: "December 2026" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );

    await waitFor(() => {
      expect(sent).toEqual([
        {
          date: "2026-10-17",
          postings: [
            {
              account_id: cardID,
              amount: money(-713),
              statement: "2026-12",
            },
            { account_id: foodID, amount: money(713) },
          ],
        },
      ]);
    });
  });

  it("offers income categories first on an income", async () => {
    await renderApp("/transactions/new", {
      fetch: fakeApi({
        ...sharedRoutes,
        "GET /api/v1/accounts": () =>
          json(200, {
            items: [
              ...accounts,
              {
                id: "99999999-9999-4999-8999-999999999999",
                name: "Salario",
                class: "income",
                currency: "BRL",
              },
            ],
          }),
      }),
    });
    await chooseEntryKind(userEvent.setup(), catalogEn["entry.kind.income"]);

    await userEvent.click(
      await screen.findByRole("combobox", {
        name: catalogEn["category.label"],
      }),
    );

    const options = await screen.findAllByRole("option");
    expect(options[0]).toHaveTextContent("Salario");
  });

  it("records a transfer between two accounts", async () => {
    const sent: unknown[] = [];
    await renderApp("/transactions/new", { fetch: api(sent) });
    await chooseEntryKind(userEvent.setup(), catalogEn["entry.kind.transfer"]);
    await userEvent.type(
      screen.getByRole("textbox", { name: catalogEn["entry.amount"] }),
      "50000",
    );
    await chooseAccount(catalogEn["entry.from"], "Itau");
    await chooseAccount(catalogEn["entry.to"], "Reserva");
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );
    await waitFor(() => {
      expect(sent).toEqual([
        {
          date: "2026-10-17",
          postings: [
            { account_id: checkingID, amount: money(-50000) },
            { account_id: savingsID, amount: money(50000) },
          ],
        },
      ]);
    });
  });

  it("opens the transfer form with the destination from the route", async () => {
    await renderApp(`/transactions/new?kind=transfer&to_account_id=${cashID}`, {
      fetch: investmentApi([]),
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: new RegExp(catalogEn["entry.to"]) }),
      ).toHaveTextContent("XP cash");
    });
  });

  it("leaves the destination empty for a closed or unknown account", async () => {
    const closedCashID = "b0000000-0000-4000-8000-000000000005";
    const unknownID = "b0000000-0000-4000-8000-0000000000ff";
    for (const id of [closedCashID, unknownID]) {
      sessionStorage.clear();
      const view = await renderApp(
        `/transactions/new?kind=transfer&to_account_id=${id}`,
        { fetch: investmentApi([]) },
      );
      const to = await screen.findByRole("button", {
        name: new RegExp(catalogEn["entry.to"]),
      });
      await screen.findByRole("button", { name: catalogEn["entry.save"] });
      expect(to).not.toHaveTextContent("XP");
      view.unmount();
    }
  });

  it("stores the brokerage of the route in the trade draft", async () => {
    await renderApp(`/transactions/new?kind=trade&brokerage_id=${brokerID}`, {
      fetch: investmentApi([]),
    });
    await screen.findByRole("button", {
      name: new RegExp(catalogEn["trade.brokerage"]),
    });
    expect(
      JSON.parse(sessionStorage.getItem("equori.draft.new-trade") ?? "{}"),
    ).toMatchObject({ brokerageId: brokerID });
  });

  it("records the date the owner sets", async () => {
    const sent: unknown[] = [];
    await renderApp("/transactions/new", { fetch: api(sent) });
    await userEvent.type(
      await screen.findByRole("textbox", { name: catalogEn["entry.amount"] }),
      "12000",
    );
    await chooseAccount(catalogEn["entry.payWith"], "Itau");
    await pick(catalogEn["category.label"], "Mercado");

    const date = screen.getByRole("group", {
      name: new RegExp(`^${catalogEn["entry.date"]}`),
    });
    await userEvent.click(
      within(date).getByRole("spinbutton", { name: "month" }),
    );
    await userEvent.keyboard("09");
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );

    await waitFor(() => {
      expect(sent).toMatchObject([{ date: "2026-09-17" }]);
    });
  });

  it("offers the postings in the advanced kind", async () => {
    await renderApp("/transactions/new", { fetch: api([]) });
    await screen.findByRole("textbox", { name: catalogEn["entry.amount"] });

    await chooseEntryKind(userEvent.setup(), catalogEn["entry.kind.advanced"]);

    expect(
      await screen.findByRole("spinbutton", {
        name: catalogEn["entry.row.amount"].replace("{index}", "1"),
      }),
    ).toBeInTheDocument();
  });

  it("names the missing fields before sending anything", async () => {
    const sent: unknown[] = [];
    await renderApp("/transactions/new", { fetch: api(sent) });
    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["entry.save"] }),
    );
    expect(screen.getByText(catalogEn["entry.fixFields"])).toBeInTheDocument();
    expect(
      screen.getByText(catalogEn["entry.required.amount"]),
    ).toBeInTheDocument();
    expect(
      screen.getByText(catalogEn["entry.required.account"]),
    ).toBeInTheDocument();
    expect(
      screen.getByText(catalogEn["entry.required.category"]),
    ).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it("puts a refusal of the server under the field it names", async () => {
    const sent: unknown[] = [];
    await renderApp("/transactions/new", {
      fetch: api(sent, () =>
        problem(422, "validation_failed", {
          errors: [
            { field: "postings[1].account_id", message: "Category is closed." },
          ],
        }),
      ),
    });
    await userEvent.type(
      await screen.findByRole("textbox", {
        name: catalogEn["entry.amount"],
      }),
      "100",
    );
    await chooseAccount(catalogEn["entry.payWith"], "Itau");
    await pick(catalogEn["category.label"], "Lazer");
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );
    expect(await screen.findByText("Category is closed.")).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", {
        name: catalogEn["category.label"],
      }),
    ).toHaveAttribute("aria-invalid", "true");
  });

  it("keeps what was typed after leaving the form", async () => {
    const { router } = await renderApp("/transactions/new", {
      fetch: api([]),
    });
    await userEvent.type(
      await screen.findByRole("textbox", {
        name: optionalName(catalogEn["facts.description"]),
      }),
      "Half done",
    );
    await act(async () => {
      await router.navigate({ to: "/transactions" });
    });
    await act(async () => {
      await router.navigate({ to: "/transactions/new" });
    });
    expect(
      await screen.findByRole("textbox", {
        name: optionalName(catalogEn["facts.description"]),
      }),
    ).toHaveValue("Half done");
  });
});

// An account in a currency other than the base: the entry carries its value in the base currency,
// taken from the stored price until the owner types another (DM1; feature-design C2, C3).
describe("NewTransactionPage on an account in another currency", () => {
  const walletID = "99999999-9999-4999-8999-999999999999";
  const cashbackID = "66666666-6666-4666-8666-666666666666";
  const valueIn = catalogEn["entry.baseAmount"].replace("{currency}", "BRL");

  function foreignApi(sent: unknown[], price: string | undefined) {
    return fakeApi({
      ...sharedRoutes,
      "GET /api/v1/instruments": () =>
        json(200, {
          items: [
            { code: "BRL", type: "currency", scale: 2, name: "Real" },
            { code: "USD", type: "currency", scale: 2, name: "US Dollar" },
          ],
        }),
      "GET /api/v1/accounts": () =>
        json(200, {
          items: [
            ...accounts,
            {
              id: walletID,
              name: "Meli",
              class: "asset",
              kind: "wallet",
              currency: "USD",
            },
            {
              id: cashbackID,
              name: "Cashback",
              class: "income",
              currency: "BRL",
            },
          ],
        }),
      "GET /api/v1/prices": (req) => {
        const query = new URL(req.url).searchParams;
        return json(200, {
          items:
            price === undefined
              ? []
              : [
                  {
                    instrument: query.get("instrument"),
                    quote_instrument: query.get("quote_instrument"),
                    date: "2026-10-16",
                    value: price,
                    source: "bcb_ptax",
                  },
                ],
        });
      },
      "POST /api/v1/transactions": async (req) => {
        sent.push(await req.json());
        return json(201, transactionFixture());
      },
    });
  }

  async function fillIncome() {
    await chooseEntryKind(userEvent.setup(), catalogEn["entry.kind.income"]);
    await userEvent.type(
      screen.getByRole("textbox", { name: catalogEn["entry.amount"] }),
      "235",
    );
    await chooseAccount(catalogEn["entry.receiveIn"], "Meli");
    await pick(catalogEn["category.label"], "Cashback");
  }

  it("records an income valued by the stored price", async () => {
    const sent: unknown[] = [];
    await renderApp("/transactions/new", { fetch: foreignApi(sent, "5.4830") });

    await fillIncome();
    await screen.findByText(/1 USD = 5[.,]4830 BRL/);
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );

    await waitFor(() => {
      expect(sent).toEqual([
        {
          date: "2026-10-17",
          postings: [
            {
              account_id: walletID,
              amount: { amount: 235, currency: "USD" },
              weight: money(1289),
            },
            { account_id: cashbackID, amount: money(-1289) },
          ],
        },
      ]);
    });
  });

  it("asks for the value when no price is stored, and sends the typed one", async () => {
    const sent: unknown[] = [];
    await renderApp("/transactions/new", {
      fetch: foreignApi(sent, undefined),
    });

    await fillIncome();
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );

    expect(
      await screen.findByText(catalogEn["entry.required.baseAmount"]),
    ).toBeInTheDocument();
    expect(sent).toEqual([]);

    await userEvent.type(
      screen.getByRole("textbox", { name: valueIn }),
      "1300",
    );
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );

    await waitFor(() => {
      expect(sent).toEqual([
        {
          date: "2026-10-17",
          postings: [
            {
              account_id: walletID,
              amount: { amount: 235, currency: "USD" },
              weight: money(1300),
            },
            { account_id: cashbackID, amount: money(-1300) },
          ],
        },
      ]);
    });
  });

  it("keeps a typed value when the amount changes", async () => {
    const sent: unknown[] = [];
    await renderApp("/transactions/new", { fetch: foreignApi(sent, "5.4830") });

    await fillIncome();
    await screen.findByText(/1 USD = 5[.,]4830 BRL/);
    const value = screen.getByRole("textbox", { name: valueIn });
    await userEvent.clear(value);
    await userEvent.type(value, "1250");
    await userEvent.type(
      screen.getByRole("textbox", { name: catalogEn["entry.amount"] }),
      "0",
    );
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );

    await waitFor(() => {
      expect(sent).toEqual([
        {
          date: "2026-10-17",
          postings: [
            {
              account_id: walletID,
              amount: { amount: 2350, currency: "USD" },
              weight: money(1250),
            },
            { account_id: cashbackID, amount: money(-1250) },
          ],
        },
      ]);
    });
  });
});
