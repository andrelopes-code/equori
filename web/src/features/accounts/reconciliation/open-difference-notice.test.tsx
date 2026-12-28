import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import { accountRoutes, checkingID, money } from "@/testing/account-api";
import { fakeApi, json } from "@/testing/fake-api";
import { renderApp } from "@/testing/render-app";
import { setViewport } from "@/testing/viewport";

// The balance waiting to be reconciled is offered on every tab of the account, a phone included,
// and only once on the reconciliation tab.
describe("OpenDifferenceNotice", () => {
  afterEach(() => {
    setViewport(1440);
  });

  it.each([1440, 390])(
    "reconciles a balance that matches from the first tab at %s px",
    async (width) => {
      const bodies: unknown[] = [];
      await renderApp(`/accounts/${checkingID}`, {
        width,
        fetch: api(0, bodies),
      });

      await userEvent.click(
        await screen.findByRole("button", {
          name: catalogEn["reconciliation.resolve.matches"],
        }),
      );

      expect(
        await screen.findByText(catalogEn["reconciliation.result.reconciled"]),
      ).toBeInTheDocument();
      expect(bodies).toEqual([{ resolution: "transactions_added" }]);
      expect(screen.queryByText(/adjustment/i)).toBeNull();
    },
  );

  it("offers the resolutions of a difference from the first tab", async () => {
    const bodies: unknown[] = [];
    await renderApp(`/accounts/${checkingID}`, { fetch: api(-1000, bodies) });

    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["reconciliation.resolve.adjustment"].replace(
          "{amount}",
          "−R$10.00",
        ),
      }),
    );

    await waitFor(() => {
      expect(bodies).toEqual([{ resolution: "adjustment" }]);
    });
  });

  it("draws the balance once on the reconciliation tab", async () => {
    await renderApp(`/accounts/${checkingID}?tab=reconciliation`, {
      fetch: api(0, []),
    });

    expect(
      await screen.findAllByRole("button", {
        name: catalogEn["reconciliation.resolve.matches"],
      }),
    ).toHaveLength(1);
  });

  it("draws nothing for a reconciled account", async () => {
    await renderApp(`/accounts/${checkingID}`, { fetch: api(undefined, []) });
    await screen.findByRole("region", { name: catalogEn["account.figures"] });

    expect(
      screen.queryByRole("button", {
        name: catalogEn["reconciliation.resolve.matches"],
      }),
    ).toBeNull();
  });
});

function api(difference: number | undefined, bodies: unknown[]) {
  let settled = false;

  return fakeApi(
    accountRoutes({
      [`GET /api/v1/accounts/${checkingID}/reconciliation`]: () =>
        json(
          200,
          settled || difference === undefined
            ? { last_reconciled_on: "2026-10-15" }
            : {
                last_reconciled_on: "2026-09-30",
                open_difference: {
                  assertion_id: "a9",
                  date: "2026-10-15",
                  difference: money(difference),
                },
              },
        ),
      "POST /api/v1/balance-assertions/a9/resolve": async (req) => {
        const body = (await req.json()) as { resolution: string };
        bodies.push(body);
        settled = true;

        return json(200, {
          assertion: {
            id: "a9",
            account_id: checkingID,
            date: "2026-10-15",
            amount: money(523055),
            source: "manual",
            recorded_at: "2026-10-15T12:00:00Z",
            reconciled: true,
          },
          difference: money(difference ?? 0),
          resolution: body.resolution,
        });
      },
    }),
  );
}
