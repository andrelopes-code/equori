import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { components } from "@/api/schema.gen";
import { TradesConfirm } from "@/features/accounts/trades-confirm/trades-confirm";
import { catalogPtBR } from "@/i18n/catalog.pt-BR";
import { fakeApi, json } from "@/testing/fake-api";
import { renderWithProviders } from "@/testing/render-app";

type ExternalRecord = components["schemas"]["ExternalRecord"];

const account = "0198a000-0000-7000-8000-000000000004";
const petr4 = "0198a000-0000-7000-8000-000000000001";
const vale3 = "0198a000-0000-7000-8000-000000000005";

const record: ExternalRecord = {
  id: "0198a000-0000-7000-8000-000000000002",
  batch_id: "0198a000-0000-7000-8000-000000000003",
  account_id: account,
  date: "2026-10-22",
  amount: { amount: -50000, currency: "BRL" },
  description: "Débito B3",
  state: "needs_review",
  review_reason: "unlinked_trades",
  candidates: [petr4, vale3],
};

const trade = (id: string, description: string, amount: number) => () =>
  json(200, {
    id,
    date: "2026-10-20",
    description,
    postings: [
      { account_id: account, amount: { amount, currency: "BRL" } },
      {
        account_id: "0198a000-0000-7000-8000-000000000009",
        amount: { amount: 1, currency: description },
      },
    ],
  });

describe("TradesConfirm", () => {
  it("confirms only a selection that sums to the line (A273 NM10)", async () => {
    const onConfirm = vi.fn();
    const fetch = fakeApi({
      "GET /api/v1/me": () =>
        json(200, {
          id: 1,
          email: "a@b.c",
          books_id: 1,
          role: "admin",
          language: "pt",
          region: "BR",
        }),
      [`GET /api/v1/transactions/${petr4}`]: trade(petr4, "PETR4", -30000),
      [`GET /api/v1/transactions/${vale3}`]: trade(vale3, "VALE3", -20000),
    });

    renderWithProviders(
      <TradesConfirm
        record={record}
        scale={() => 2}
        busy={false}
        onConfirm={onConfirm}
      />,
      { fetch },
    );

    const confirm = await screen.findByRole("button", {
      name: catalogPtBR["batch.trades.confirm"],
    });
    await userEvent.click(
      await screen.findByRole("checkbox", { name: /PETR4/ }),
    );

    expect(confirm).toBeDisabled();

    await userEvent.click(screen.getByRole("checkbox", { name: /VALE3/ }));

    expect(confirm).toBeEnabled();

    await userEvent.click(confirm);

    expect(onConfirm).toHaveBeenCalledWith([petr4, vale3]);
  });
});
