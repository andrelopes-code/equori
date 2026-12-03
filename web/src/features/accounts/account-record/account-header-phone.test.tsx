import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import {
  accountFixtures,
  accountRoutes,
  checkingID,
} from "@/testing/account-api";
import { fakeApi, json } from "@/testing/fake-api";
import { renderApp } from "@/testing/render-app";

const checking = accountFixtures.find((a) => a.id === checkingID);

describe("Account header on a phone", () => {
  it("keeps the menu alone on the row and lists the new transaction in it (PH2)", async () => {
    await renderApp(`/accounts/${checkingID}`, {
      fetch: fakeApi(accountRoutes()),
      width: 390,
    });

    const heading = await screen.findByRole("heading", {
      name: "Nubank",
    });
    const header = heading.closest<HTMLElement>('[data-ui="page-header"]');
    if (header === null)
      throw new Error("the heading is outside a page header");
    expect(
      within(header).queryByRole("button", {
        name: catalogEn["account.newTransaction"],
      }),
    ).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["account.more"] }),
    );
    expect(
      await screen.findByRole("menuitem", {
        name: catalogEn["account.newTransaction"],
      }),
    ).toBeInTheDocument();
  });

  it("draws a closed account as a notice that reopens it (PH3)", async () => {
    const api = fakeApi(
      accountRoutes({
        [`GET /api/v1/accounts/${checkingID}`]: () =>
          json(200, { ...checking, closed_on: "2026-10-01" }),
      }),
    );

    await renderApp(`/accounts/${checkingID}`, { fetch: api, width: 390 });

    const notice = await screen.findByRole("button", { name: /^Closed on/ });
    expect(notice).toHaveTextContent(catalogEn["account.notice.reopen"]);
    await userEvent.click(notice);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
