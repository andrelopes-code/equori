import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import {
  accountRoutes,
  cardID,
  cardRoutes,
  closedStatementID,
  statementFixtures,
} from "@/testing/account-api";
import { fakeApi, json } from "@/testing/fake-api";
import { renderApp } from "@/testing/render-app";

function api() {
  return fakeApi(
    accountRoutes({
      ...cardRoutes(),
      [`GET /api/v1/statements/${closedStatementID}`]: () =>
        json(200, { ...statementFixtures[0], postings: [] }),
    }),
  );
}

describe("Statement header on a phone", () => {
  it("moves the labelled commands into the menu (PH2)", async () => {
    await renderApp(`/cards/${cardID}/statements/${closedStatementID}`, {
      fetch: api(),
      width: 390,
    });

    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["account.more"] }),
    );
    for (const key of [
      "statement.pay",
      "statement.finance",
      "statement.reconcile",
      "statement.facts",
    ] as const) {
      expect(
        screen.getByRole("menuitem", { name: catalogEn[key] }),
      ).toBeInTheDocument();
    }
  });

  it("states what a closed statement owes in a notice that opens the payment (PH4)", async () => {
    await renderApp(`/cards/${cardID}/statements/${closedStatementID}`, {
      fetch: api(),
      width: 390,
    });

    const notice = await screen.findByRole("button", {
      name: new RegExp(`^${catalogEn["statement.status.closed"]}`),
    });
    expect(notice).toHaveTextContent("R$1,800.00");
    await userEvent.click(notice);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
