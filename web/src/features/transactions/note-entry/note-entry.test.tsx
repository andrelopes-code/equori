import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import { catalogPtBR } from "@/i18n/catalog.pt-BR";
import { problem } from "@/testing/fake-api";
import {
  brokerID,
  cashID,
  foreignInstruments,
  investmentApi,
  usdCash,
  usdCashID,
} from "@/testing/investment-api";
import { optionalName } from "@/testing/optional-name";
import { txID } from "@/testing/transaction-api";
import { renderApp } from "@/testing/render-app";

const path = `/transactions/new?kind=brokerage_note&brokerage_id=${brokerID}`;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("brokerage note entry", () => {
  // S427: two purchases and the costs of the note; each order carries its share of the costs.
  it("sends the orders in order with the costs of the note and shows each share", async () => {
    const sent: unknown[] = [];
    await renderApp(path, { fetch: investmentApi(sent) });
    await fillOrder(1, "MXRF11", "100", "30.00");
    await userEvent.click(await addOrder());
    await fillOrder(2, "PETR4", "100", "30.05");
    await userEvent.type(
      screen.getByRole("textbox", {
        name: optionalName(catalogEn["note.fees"]),
      }),
      "251",
    );

    expect(
      await within(order(1)).findByText(/Cost share .*1\.25$/),
    ).toBeVisible();
    expect(within(order(2)).getByText(/Cost share .*1\.26$/)).toBeVisible();

    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]).toEqual({
      brokerage_id: brokerID,
      cash_account_id: cashID,
      date: "2026-10-17",
      fees: { amount: 251, currency: "BRL" },
      orders: [
        {
          side: "buy",
          instrument: "MXRF11",
          quantity: { amount: 100, currency: "MXRF11" },
          unit_price: "30.00",
        },
        {
          side: "buy",
          instrument: "PETR4",
          quantity: { amount: 100, currency: "PETR4" },
          unit_price: "30.05",
        },
      ],
    });
  });

  it("writes the unit price of an order with the grouping of the language", async () => {
    await renderApp(path, { fetch: investmentApi([]) });
    await screen.findByRole("group", { name: orderName(1) });
    const price = within(order(1)).getByRole("textbox", {
      name: catalogEn["trade.unitPrice"],
    });

    await userEvent.type(price, "1234.5");
    await userEvent.tab();

    expect(price).toHaveValue("1,234.5");
  });

  it("keeps the title and the removal of an order on one line, and its figures in one text", async () => {
    await renderApp(path, { fetch: investmentApi([]) });
    await fillOrder(1, "MXRF11", "100", "30.00");
    await userEvent.type(
      screen.getByRole("textbox", {
        name: optionalName(catalogEn["note.fees"]),
      }),
      "251",
    );

    const row = within(order(1));
    const legend = order(1).querySelector("legend");
    if (legend === null) throw new Error("the order has no legend");

    expect(
      within(legend).getByRole("button", {
        name: catalogEn["note.removeOrder"].replace("{n}", "1"),
      }),
    ).toBeVisible();
    expect(
      await row.findByText(/^Gross .*3,000\.00 · Cost share .*2\.51$/),
    ).toBeVisible();
  });

  it("asks for at least one order before sending", async () => {
    const sent: unknown[] = [];
    await renderApp(path, { fetch: investmentApi(sent) });
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["note.removeOrder"].replace("{n}", "1"),
      }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );

    expect(
      await screen.findByText(catalogEn["note.required.orders"]),
    ).toBeVisible();
    expect(sent).toHaveLength(0);
  });

  it("puts a refusal of the server under the field of the order it names", async () => {
    const sent: unknown[] = [];
    const refusal = () =>
      problem(422, "validation_failed", {
        errors: [{ field: "orders[1].quantity", message: "Too many units." }],
      });
    await renderApp(path, {
      fetch: investmentApi(sent, { noteAnswer: refusal }),
    });
    await fillOrder(1, "MXRF11", "100", "30.00");
    await userEvent.click(await addOrder());
    await fillOrder(2, "PETR4", "100", "30.05");
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.save"] }),
    );

    expect(await within(order(2)).findByText("Too many units.")).toBeVisible();
    expect(within(order(1)).queryByText("Too many units.")).toBeNull();
  });

  // ADR 027 S3: the form is a phone route; the orders stand one below the other.
  it("stacks the orders in one column on a phone", async () => {
    await renderApp(path, { width: 390, fetch: investmentApi([]) });
    await userEvent.click(await addOrder());

    const orders = screen.getAllByRole("group", { name: /^Order \d$/ });

    expect(orders).toHaveLength(2);
    expect(orders[0]?.parentElement).toBe(orders[1]?.parentElement);
    expect(orders[0]?.nextElementSibling).toBe(orders[1]);
  });

  // The toast of "Save and add another" names the kind recorded; "View" opens the transaction.
  it("announces the recorded entry in a toast that opens it", async () => {
    const { router } = await renderApp(path, { fetch: investmentApi([]) });
    await fillOrder(1, "MXRF11", "100", "30.00");

    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.saveAnother"] }),
    );

    expect(
      await screen.findAllByText(catalogEn["note.created"]),
    ).not.toHaveLength(0);

    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["entry.view"] }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/transactions/${txID}`);
    });
  });
});

function order(n: number) {
  return screen.getByRole("group", { name: orderName(n) });
}

function orderName(n: number) {
  return catalogEn["note.order"].replace("{n}", String(n));
}

async function addOrder() {
  return screen.findByRole("button", { name: catalogEn["note.addOrder"] });
}

async function fillOrder(
  n: number,
  code: string,
  quantity: string,
  price: string,
) {
  await screen.findByRole("group", { name: orderName(n) });
  const row = within(order(n));
  const instrument = row.getByRole("combobox", {
    name: catalogEn["trade.investment"],
  });
  await userEvent.click(instrument);
  await userEvent.type(instrument, code);
  await waitFor(() => {
    expect(screen.getAllByRole("option").length).toBeGreaterThan(0);
  });
  await userEvent.keyboard("{ArrowDown}{Enter}");
  // The keys wait for the answer to the typed text; the choice lands with it.
  await waitFor(() => {
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  await userEvent.type(
    row.getByRole("textbox", { name: catalogEn["trade.quantity"] }),
    quantity,
  );
  await userEvent.type(
    row.getByRole("textbox", { name: catalogEn["trade.unitPrice"] }),
    price,
  );
}

describe("brokerage note entry in another currency", () => {
  // FC19, S774: one rate for the whole note, the costs in the cash currency.
  it("sends one exchange rate and the costs in the cash currency", async () => {
    const sent: unknown[] = [];
    localStorage.setItem(
      "equori.locale",
      JSON.stringify({ language: "pt", region: "BR" }),
    );
    sessionStorage.setItem(
      "equori.draft.note-draft",
      JSON.stringify({
        brokerageId: brokerID,
        cashAccountId: usdCashID,
        date: "2026-10-17",
        settlementDate: null,
        fees: 100,
        taxes: 0,
        taxesCategoryId: null,
        description: "",
        exchangeRate: null,
        orders: [
          {
            side: "buy",
            instrument: "VOO",
            quantity: 10,
            unitPrice: "500.00",
          },
        ],
      }),
    );
    await renderApp(path, {
      fetch: investmentApi(sent, {
        extraAccounts: [usdCash],
        extraInstruments: foreignInstruments,
      }),
    });

    await userEvent.type(
      await screen.findByRole("textbox", {
        name: optionalName(catalogPtBR["trade.exchangeRate"], "opcional"),
      }),
      "5,20",
    );
    await userEvent.click(
      screen.getByRole("button", { name: catalogPtBR["entry.save"] }),
    );

    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]).toMatchObject({
      cash_account_id: usdCashID,
      exchange_rate: "5.20",
      fees: { amount: 100, currency: "USD" },
    });
  });
});
