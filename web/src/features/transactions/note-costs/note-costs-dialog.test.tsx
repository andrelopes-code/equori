import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { NoteCostsDialog } from "@/features/transactions/note-costs/note-costs-dialog";
import type { NoteCostsGroup } from "@/features/transactions/note-costs/note-costs-groups";
import { catalogEn } from "@/i18n/catalog.en";
import { fakeApi, json, problem } from "@/testing/fake-api";
import { renderWithProviders } from "@/testing/render-app";

const quantity = (amount: number, currency: string) => ({ amount, currency });
const brl = (amount: number) => ({ amount, currency: "BRL" });

const group: NoteCostsGroup = {
  id: "n1",
  date: "2026-10-10",
  currency: "BRL",
  codes: ["PETR4", "VALE3"],
  sale: false,
  orders: [
    {
      transactionId: "t1",
      code: "PETR4",
      side: "buy",
      quantity: quantity(100, "PETR4"),
      gross: brl(3000),
    },
    {
      transactionId: "t2",
      code: "VALE3",
      side: "buy",
      quantity: quantity(50, "VALE3"),
      gross: brl(2000),
    },
  ],
};

describe("NoteCostsDialog", () => {
  // TC11: the costs go to the first order of the note.
  it("sends the fees to the first order of the group and closes", async () => {
    const sent: unknown[] = [];
    const closed: boolean[] = [];
    const fetch = api({
      "PUT /api/v1/trades/t1/costs": async (req) => {
        sent.push(await req.json());
        return json(200, { transactions: [] });
      },
    });
    renderWithProviders(
      <NoteCostsDialog
        group={group}
        open
        onOpenChange={(open) => closed.push(open)}
      />,
      { fetch },
    );

    await userEvent.type(await feesField(), "40");
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["noteCosts.save"] }),
    );

    await waitFor(() => {
      expect(sent).toEqual([{ fees: { amount: 40, currency: "BRL" } }]);
    });
    await waitFor(() => {
      expect(closed).toEqual([false]);
    });
  });

  it("shows the problem of the fees under the fees field", async () => {
    const fetch = api({
      "PUT /api/v1/trades/t1/costs": () =>
        problem(422, "validation_failed", {
          errors: [{ field: "fees", message: "Fees must not be negative" }],
        }),
    });
    renderWithProviders(
      <NoteCostsDialog group={group} open onOpenChange={() => undefined} />,
      { fetch },
    );

    await userEvent.type(await feesField(), "40");
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["noteCosts.save"] }),
    );

    expect(await screen.findByText("Fees must not be negative")).toBeVisible();
  });

  it("lists each order with its side, quantity and gross", async () => {
    renderWithProviders(
      <NoteCostsDialog group={group} open onOpenChange={() => undefined} />,
      { fetch: api({}) },
    );

    expect(await screen.findAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("PETR4")).toBeVisible();
    expect(screen.getByText("Buy · 100")).toBeVisible();
    expect(screen.getByText("VALE3")).toBeVisible();
    expect(screen.getByText("Buy · 50")).toBeVisible();
  });

  it("asks for the withheld tax only when the group holds a sale", async () => {
    const taxes = new RegExp(`^${catalogEn["noteCosts.taxes"]}`);
    const { unmount } = renderWithProviders(
      <NoteCostsDialog group={group} open onOpenChange={() => undefined} />,
      { fetch: api({}) },
    );
    await feesField();
    expect(screen.queryByRole("textbox", { name: taxes })).toBeNull();
    unmount();

    renderWithProviders(
      <NoteCostsDialog
        group={{ ...group, sale: true }}
        open
        onOpenChange={() => undefined}
      />,
      { fetch: api({}) },
    );

    expect(await screen.findByRole("textbox", { name: taxes })).toBeVisible();
  });
});

function feesField() {
  return screen.findByRole("textbox", {
    name: new RegExp(`^${catalogEn["noteCosts.fees"]}`),
  });
}

function api(routes: Parameters<typeof fakeApi>[0]) {
  return fakeApi({
    "GET /api/v1/instruments": () =>
      json(200, {
        items: [
          { code: "BRL", type: "currency", scale: 2, name: "Real" },
          { code: "PETR4", type: "stock", scale: 0, name: "PETR4" },
          { code: "VALE3", type: "stock", scale: 0, name: "VALE3" },
        ],
      }),
    ...routes,
  });
}
