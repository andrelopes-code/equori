import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import { brokerageID, reserveID } from "@/testing/account-api";
import { json } from "@/testing/fake-api";
import { planningApi as api, rent, rentID } from "@/testing/planning-api";
import { renderApp } from "@/testing/render-app";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

const saving = { ...rent, kind: "savings" as const, counterpart_id: reserveID };

async function openMenu() {
  await userEvent.click(
    await screen.findByRole("button", {
      name: catalogEn["schedule.moreActions"],
    }),
  );
}

// Chooses an option of the brokerage select and returns the names it offered.
async function chooseBrokerage(scope: HTMLElement, name: string) {
  await userEvent.click(
    within(scope).getByRole("combobox", {
      name: catalogEn["schedule.brokerage"],
    }),
  );
  const offered = (await screen.findAllByRole("option")).map(
    (o) => o.textContent,
  );
  await userEvent.click(screen.getByRole("option", { name }));

  return offered;
}

// Schedule brokerage A278, SB7.
describe("Brokerage of a saving", () => {
  function savingApi(
    sent: unknown[],
    schedule: Record<string, unknown> = saving,
  ) {
    return api({
      [`GET /api/v1/schedules/${rentID}`]: () => json(200, schedule),
      [`PATCH /api/v1/schedules/${rentID}`]: async (req) => {
        sent.push(await req.json());
        return json(200, schedule);
      },
    });
  }

  it("offers the open brokerages without a parent and sends the one chosen", async () => {
    const sent: unknown[] = [];
    await renderApp(`/planning/schedules/${rentID}`, {
      fetch: savingApi(sent),
    });
    await openMenu();
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: catalogEn["schedule.brokerage.edit"],
      }),
    );
    const dialog = await screen.findByRole("dialog");

    const offered = await chooseBrokerage(dialog, "Corretora");
    await userEvent.click(
      within(dialog).getByRole("button", { name: catalogEn["schedule.save"] }),
    );

    expect(offered).toEqual([
      catalogEn["schedule.brokerage.none"],
      "Corretora",
    ]);
    await waitFor(() => {
      expect(sent).toEqual([{ brokerage_id: brokerageID }]);
    });
  });

  it("names the brokerage among the facts and clears it with none", async () => {
    const sent: unknown[] = [];
    await renderApp(`/planning/schedules/${rentID}`, {
      fetch: savingApi(sent, { ...saving, brokerage_id: brokerageID }),
    });
    const facts = await screen.findByLabelText(catalogEn["schedule.facts"]);
    await waitFor(() => {
      expect(facts).toHaveTextContent(
        `${catalogEn["schedule.brokerage"]}Corretora`,
      );
    });
    await openMenu();
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: catalogEn["schedule.brokerage.edit"],
      }),
    );
    const dialog = await screen.findByRole("dialog");

    await chooseBrokerage(dialog, catalogEn["schedule.brokerage.none"]);
    await userEvent.click(
      within(dialog).getByRole("button", { name: catalogEn["schedule.save"] }),
    );

    await waitFor(() => {
      expect(sent).toEqual([{ brokerage_id: null }]);
    });
  });

  it("offers no brokerage for a bill", async () => {
    await renderApp(`/planning/schedules/${rentID}`, { fetch: api() });
    await openMenu();
    await screen.findByRole("menuitem", { name: catalogEn["schedule.rename"] });

    expect(
      screen.queryByRole("menuitem", {
        name: catalogEn["schedule.brokerage.edit"],
      }),
    ).toBeNull();
  });

  it("asks for the brokerage on the new schedule form of a saving only", async () => {
    await renderApp("/planning/schedules/new", { fetch: api() });
    await screen.findByRole("textbox", {
      name: catalogEn["schedule.description"],
    });

    expect(
      screen.queryByRole("combobox", { name: catalogEn["schedule.brokerage"] }),
    ).toBeNull();

    await userEvent.click(
      screen.getByRole("combobox", { name: catalogEn["schedule.kind"] }),
    );
    await userEvent.click(
      await screen.findByRole("option", {
        name: catalogEn["scheduled.kind.savings"],
      }),
    );

    expect(
      await screen.findByRole("combobox", {
        name: catalogEn["schedule.brokerage"],
      }),
    ).toHaveTextContent(catalogEn["schedule.brokerage.none"]);
  });
});
