import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { adjustmentLabel } from "@/features/accounts";
import { catalogEn } from "@/i18n/catalog.en";
import {
  accountFixtures,
  accountRoutes,
  cardID,
  cardRoutes,
  closedStatementID,
  foodID,
  money,
  openStatementID,
  statement,
  statementFixtures,
} from "@/testing/account-api";
import { fakeApi, json, problem } from "@/testing/fake-api";
import { moneyValue } from "@/testing/money-value";
import { optionalName } from "@/testing/optional-name";
import { renderApp } from "@/testing/render-app";

type Route = (req: Request) => Response | Promise<Response>;
interface Sent {
  route: string;
  body?: unknown;
}

function api(sent: Sent[] = [], overrides: Record<string, Route> = {}) {
  const record = (route: string, answer: Response) => async (req: Request) => {
    sent.push({ route, body: await req.json() });
    return answer;
  };
  return fakeApi(
    accountRoutes({
      ...cardRoutes(),
      [`POST /api/v1/accounts/${cardID}/cards`]: record(
        "card",
        json(201, {
          id: "pc3",
          holder: "Bia",
          last_four: "5555",
          virtual: true,
          active: true,
        }),
      ),
      "PATCH /api/v1/cards/pc2": record("patch pc2", json(200, {})),
      "DELETE /api/v1/cards/pc2": () => {
        sent.push({ route: "delete pc2" });
        return new Response(null, { status: 204 });
      },
      [`POST /api/v1/accounts/${cardID}/billing-cycle-rules`]: record(
        "rule",
        json(201, {}),
      ),
      [`POST /api/v1/accounts/${cardID}/credit-limits`]: record(
        "limit",
        json(201, {}),
      ),
      "POST /api/v1/installment-purchases": record(
        "installments",
        json(201, {}),
      ),
      [`GET /api/v1/accounts/${cardID}/statement-placement`]: () =>
        json(200, {
          reference: "2026-11",
          closing_date: "2026-11-05",
          due_date: "2026-11-12",
        }),
      ...overrides,
    }),
  );
}

function words(key: keyof typeof catalogEn, values: Record<string, string>) {
  return Object.entries(values).reduce<string>(
    (text, [k, v]) => text.replace(`{${k}}`, v),
    catalogEn[key],
  );
}

describe("CardPage", () => {
  it("reads the statement now, the next to pay, the free limit and what is committed", async () => {
    await renderApp(`/cards/${cardID}`, { fetch: api() });
    const figures = await screen.findByRole("region", {
      name: catalogEn["card.figures"],
    });
    expect(
      await within(figures).findByText(moneyValue("R$2,500.00")),
    ).toBeInTheDocument();
    expect(
      within(figures).getByText(moneyValue("R$1,800.00")),
    ).toBeInTheDocument();
    expect(
      within(figures).getByText(moneyValue("R$5,500.00")),
    ).toBeInTheDocument();
    // December and January hold R$ 400,00 of installments each in the fixtures.
    expect(
      await within(figures).findByText(moneyValue("R$800.00")),
    ).toBeInTheDocument();
  });

  it("opens the current statement and the next to pay from their figures", async () => {
    await renderApp(`/cards/${cardID}`, { fetch: api() });
    const figures = await screen.findByRole("region", {
      name: catalogEn["card.figures"],
    });
    const linkOf = (label: "card.figure.current" | "card.figure.next") =>
      within(
        within(figures).getByRole("group", { name: catalogEn[label] }),
      ).findByRole("link", { name: catalogEn["cards.viewStatement"] });

    expect(await linkOf("card.figure.current")).toHaveAttribute(
      "href",
      `/cards/${cardID}/statements/${openStatementID}`,
    );
    expect(await linkOf("card.figure.next")).toHaveAttribute(
      "href",
      `/cards/${cardID}/statements/${closedStatementID}`,
    );
  });

  it("flags a free limit past the card's limit and a statement overdue", async () => {
    const card = accountFixtures.find((a) => a.id === cardID);
    await renderApp(`/cards/${cardID}`, {
      fetch: api([], {
        [`GET /api/v1/accounts/${cardID}`]: () =>
          json(200, {
            ...card,
            card: {
              credit_limit: money(800000),
              available_limit: money(-40000),
            },
          }),
        [`GET /api/v1/accounts/${cardID}/statements`]: () =>
          json(200, {
            items: statementFixtures.map((s) =>
              s.reference === "2026-10" ? { ...s, status: "overdue" } : s,
            ),
          }),
      }),
    });

    const figures = await screen.findByRole("region", {
      name: catalogEn["card.figures"],
    });
    const free = within(figures).getByRole("group", {
      name: catalogEn["cards.figure.available"],
    });
    const next = within(figures).getByRole("group", {
      name: catalogEn["card.figure.next"],
    });

    await waitFor(() => {
      expect(free).toHaveAttribute("data-attention", "danger");
    });
    expect(
      within(free).getByText(
        words("accountCard.meter.credit.over", { amount: "R$400.00" }),
      ),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(next).toHaveAttribute("data-attention", "danger");
    });
    expect(
      within(next).getByText(
        words("card.overdueNote", { count: "1", date: "10/25/2026" }),
      ),
    ).toBeInTheDocument();
  });

  it("flags nothing on a card within its limit and with nothing overdue", async () => {
    await renderApp(`/cards/${cardID}`, { fetch: api() });

    const figures = await screen.findByRole("region", {
      name: catalogEn["card.figures"],
    });
    await within(figures).findByText(moneyValue("R$5,500.00"));

    expect(figures.querySelectorAll("[data-attention]")).toHaveLength(0);
  });

  // Help catalog spec, HC3: the card links the page of a purchase in installments.
  it("links its help page from the header", async () => {
    await renderApp(`/cards/${cardID}`, { fetch: api() });

    const link = await screen.findByRole("link", {
      name: catalogEn["help.screen"],
    });

    expect(link.getAttribute("href")).toBe("/help/installments");
  });

  it("lists the statements and opens one", async () => {
    const { router } = await renderApp(`/cards/${cardID}`, { fetch: api() });
    const table = await screen.findByRole("table", {
      name: catalogEn["card.statements"],
    });
    await userEvent.click(
      await within(table).findByRole("link", { name: /October 2026/ }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/cards/${cardID}/statements/${closedStatementID}`,
      );
    });
  });

  it("splits the statement into what the bank confirmed and what it awaits (A170)", async () => {
    await renderApp(`/cards/${cardID}/statements/${openStatementID}`, {
      fetch: api([], {
        [`GET /api/v1/statements/${openStatementID}`]: () =>
          json(200, {
            ...statementFixtures[1],
            postings: [],
            confirmed_amount: money(53907),
            awaiting_amount: money(11840),
          }),
      }),
    });
    const figures = await screen.findByRole("region", {
      name: catalogEn["statement.figures"],
    });
    expect(
      await within(figures).findByText(catalogEn["statement.awaiting"]),
    ).toBeInTheDocument();
    expect(
      within(figures).getByText(moneyValue("R$118.40")),
    ).toBeInTheDocument();
    expect(
      within(figures).getByText(
        catalogEn["statement.confirmedNote"].replace("{confirmed}", "R$539.07"),
      ),
    ).toBeInTheDocument();
  });

  it("opens the foreign purchase entry with the card chosen", async () => {
    const { router } = await renderApp(`/cards/${cardID}`, { fetch: api() });
    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["account.more"] }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", {
        name: catalogEn["foreignPurchase.record"],
      }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/transactions/new");
    });
    expect(router.state.location.search).toMatchObject({
      account_id: cardID,
      kind: "foreign_purchase",
    });
  });

  it("offers to close an open card and not to reopen it", async () => {
    await renderApp(`/cards/${cardID}`, { fetch: api() });
    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["account.more"] }),
    );

    expect(
      await screen.findByRole("menuitem", { name: catalogEn["account.close"] }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: catalogEn["account.reopen"] }),
    ).toBeNull();
  });

  it("reads earlier statements a year at a time", async () => {
    const froms: (string | null)[] = [];
    const { router } = await renderApp(`/cards/${cardID}`, {
      fetch: api([], {
        [`GET /api/v1/accounts/${cardID}/statements`]: (req) => {
          froms.push(new URL(req.url).searchParams.get("from"));
          return (
            cardRoutes()[`GET /api/v1/accounts/${cardID}/statements`]?.(req) ??
            json(200, { items: [] })
          );
        },
      }),
    });
    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["card.earlier"] }),
    );
    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({ from: "2024-10" });
    });
    await waitFor(() => {
      expect(froms).toContain("2024-10");
    });
  });

  it("spreads the earlier-year button across the line on a phone", async () => {
    await renderApp(`/cards/${cardID}`, { width: 390, fetch: api([]) });

    expect(
      await screen.findByRole("button", { name: catalogEn["card.earlier"] }),
    ).toHaveAttribute("data-full-width");
  });

  it("keeps the statements on screen while an earlier year loads on a phone", async () => {
    await renderApp(`/cards/${cardID}`, {
      width: 390,
      fetch: api([], {
        [`GET /api/v1/accounts/${cardID}/statements`]: (req) =>
          new URL(req.url).searchParams.get("from") === "2024-10"
            ? new Promise<Response>(() => undefined)
            : (cardRoutes()[`GET /api/v1/accounts/${cardID}/statements`]?.(
                req,
              ) ?? json(200, { items: [] })),
      }),
    });
    const list = await screen.findByRole("list", {
      name: catalogEn["card.statements"],
    });
    const before = within(list).getAllByRole("link").length;
    const earlier = screen.getByRole("button", {
      name: catalogEn["card.earlier"],
    });

    await userEvent.click(earlier);

    expect(await within(earlier).findByRole("progressbar")).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("list", { name: catalogEn["card.statements"] }),
      ).getAllByRole("link"),
    ).toHaveLength(before);
  });

  it("draws the account's cards as a stack", async () => {
    await renderApp(`/cards/${cardID}?tab=cards`, { fetch: api() });
    const stack = await findStack();

    expect(within(stack).getAllByRole("button")).toHaveLength(2);
    expect(faceOf(stack, "1234")).toBeInTheDocument();
    expect(faceOf(stack, "9876")).toBeInTheDocument();
  });

  it("shows the network of the selected card", async () => {
    await renderApp(`/cards/${cardID}?tab=cards`, {
      fetch: api([], {
        [`GET /api/v1/accounts/${cardID}/cards`]: () =>
          json(200, {
            items: [
              {
                id: "pc1",
                holder: "Ana",
                last_four: "1234",
                virtual: false,
                active: true,
                network: "visa",
                foreign_charge_bp: 438,
              },
              {
                id: "pc2",
                holder: "Ana",
                last_four: "9876",
                virtual: true,
                active: true,
                foreign_charge_bp: 438,
              },
            ],
          }),
      }),
    });
    const stack = await findStack();

    expect(await screen.findByText("Visa")).toBeInTheDocument();

    await userEvent.click(faceOf(stack, "9876"));

    expect(
      await screen.findByText(catalogEn["card.network.none"]),
    ).toBeInTheDocument();
  });

  it("shows the selected card in the detail", async () => {
    await renderApp(`/cards/${cardID}?tab=cards`, { fetch: api() });
    const stack = await findStack();

    expect(
      screen.getByText(catalogEn["card.ending"].replace("{digits}", "1234")),
    ).toBeInTheDocument();

    await userEvent.click(faceOf(stack, "9876"));

    expect(
      await screen.findByText(
        catalogEn["card.ending"].replace("{digits}", "9876"),
      ),
    ).toBeInTheDocument();
  });

  it("adds a card and switches one off", async () => {
    const sent: Sent[] = [];
    await renderApp(`/cards/${cardID}?tab=cards`, { fetch: api(sent) });
    const stack = await findStack();
    await userEvent.click(faceOf(stack, "9876"));
    await userEvent.click(
      await screen.findByRole("switch", {
        name: catalogEn["card.activeOf"].replace("{digits}", "9876"),
      }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["card.addCard"] }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByRole("textbox", {
        name: catalogEn["accountForm.holder"],
      }),
      "Bia",
    );
    await userEvent.type(
      within(dialog).getByRole("textbox", {
        name: catalogEn["accountForm.lastFour"],
      }),
      "5555",
    );
    await userEvent.click(
      within(dialog).getByRole("checkbox", {
        name: catalogEn["accountForm.virtual"],
      }),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: catalogEn["card.addCard"] }),
    );
    await waitFor(() => {
      expect(sent).toEqual([
        { route: "patch pc2", body: { active: false } },
        {
          route: "card",
          body: { holder: "Bia", last_four: "5555", virtual: true },
        },
      ]);
    });
  });

  it("sets the network of a new card", async () => {
    const sent: Sent[] = [];
    await renderApp(`/cards/${cardID}?tab=cards`, { fetch: api(sent) });
    await findStack();
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["card.addCard"] }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByRole("textbox", {
        name: catalogEn["accountForm.holder"],
      }),
      "Bia",
    );
    await userEvent.type(
      within(dialog).getByRole("textbox", {
        name: catalogEn["accountForm.lastFour"],
      }),
      "5555",
    );
    await userEvent.click(
      within(dialog).getByRole("radio", {
        name: catalogEn["cardFace.network.visa"],
      }),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: catalogEn["card.addCard"] }),
    );

    await waitFor(() => {
      expect(sent).toEqual([
        {
          route: "card",
          body: {
            holder: "Bia",
            last_four: "5555",
            virtual: false,
            network: "visa",
          },
        },
      ]);
    });
  });

  it("clears the network of a card", async () => {
    const sent: Sent[] = [];
    await renderApp(`/cards/${cardID}?tab=cards`, {
      fetch: api(sent, {
        [`GET /api/v1/accounts/${cardID}/cards`]: () =>
          json(200, {
            items: [
              {
                id: "pc2",
                holder: "Ana",
                last_four: "9876",
                virtual: false,
                active: true,
                network: "visa",
                foreign_charge_bp: 438,
              },
            ],
          }),
      }),
    });
    await findStack();
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["card.actionsOf"].replace("{digits}", "9876"),
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: catalogEn["card.edit"] }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("radio", {
        name: catalogEn["cardFace.network.visa"],
      }),
    ).toBeChecked();
    await userEvent.click(
      within(dialog).getByRole("radio", {
        name: catalogEn["card.network.none"],
      }),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: catalogEn["detail.save"] }),
    );

    await waitFor(() => {
      expect(sent).toEqual([
        {
          route: "patch pc2",
          body: { holder: "Ana", last_four: "9876", network: "" },
        },
      ]);
    });
  });

  it("edits and removes a card", async () => {
    const sent: Sent[] = [];
    await renderApp(`/cards/${cardID}?tab=cards`, { fetch: api(sent) });
    const stack = await findStack();
    const openMenu = async () => {
      await userEvent.click(faceOf(stack, "9876"));
      await userEvent.click(
        await screen.findByRole("button", {
          name: catalogEn["card.actionsOf"].replace("{digits}", "9876"),
        }),
      );
    };

    await openMenu();
    await userEvent.click(
      await screen.findByRole("menuitem", { name: catalogEn["card.edit"] }),
    );
    const dialog = await screen.findByRole("dialog");
    const holder = within(dialog).getByRole("textbox", {
      name: catalogEn["accountForm.holder"],
    });
    expect(holder).toHaveValue("Ana");
    await userEvent.clear(holder);
    await userEvent.type(holder, "Bia");
    await userEvent.click(
      within(dialog).getByRole("button", { name: catalogEn["detail.save"] }),
    );
    await waitFor(() => {
      expect(sent).toEqual([
        { route: "patch pc2", body: { holder: "Bia", last_four: "9876" } },
      ]);
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    await openMenu();
    await userEvent.click(
      await screen.findByRole("menuitem", { name: catalogEn["card.remove"] }),
    );
    const confirm = await screen.findByRole("alertdialog");
    await userEvent.click(
      within(confirm).getByRole("button", { name: catalogEn["card.remove"] }),
    );
    await waitFor(() => {
      expect(sent.at(-1)).toEqual({ route: "delete pc2" });
    });
  });

  it("saves the appearance of a card", async () => {
    const sent: Sent[] = [];
    await renderApp(`/cards/${cardID}?tab=settings`, {
      fetch: api(sent, {
        [`PUT /api/v1/accounts/${cardID}/card-face`]: async (req) => {
          const face: unknown = await req.json();
          sent.push({ route: "face", body: face });
          return json(200, { id: cardID, face });
        },
      }),
    });
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["card.appearance.edit"],
      }),
    );
    await userEvent.click(
      await screen.findByRole("radio", {
        name: catalogEn["cardFace.color.yellow"],
      }),
    );
    await userEvent.click(
      screen.getByRole("radio", { name: catalogEn["cardFace.art.waves"] }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["card.appearance.save"] }),
    );

    await waitFor(() => {
      expect(sent).toEqual([
        {
          route: "face",
          body: {
            color: "#fce300",
            art: "waves",
            chip: null,
            orientation: null,
            brand: null,
          },
        },
      ]);
    });
    expect(
      (await screen.findAllByText(catalogEn["card.appearance.saved"])).length,
    ).toBeGreaterThan(0);
  });

  it("keeps the save disabled until the appearance changes", async () => {
    await renderApp(`/cards/${cardID}?tab=settings`, { fetch: api() });

    // Owner, 2026-11-17: the editor stays closed until asked, so the cycle and the limit show.
    expect(
      screen.queryByRole("button", { name: catalogEn["card.appearance.save"] }),
    ).toBeNull();
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["card.appearance.edit"],
      }),
    );
    const save = await screen.findByRole("button", {
      name: catalogEn["card.appearance.save"],
    });

    expect(save).toBeDisabled();

    await userEvent.click(
      screen.getByRole("radio", { name: catalogEn["cardFace.color.yellow"] }),
    );

    expect(save).toBeEnabled();
  });

  it("adds a billing cycle version and a limit version", async () => {
    const sent: Sent[] = [];
    await renderApp(`/cards/${cardID}?tab=settings`, { fetch: api(sent) });
    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["card.newRule"] }),
    );
    const rule = await screen.findByRole("dialog", {
      name: catalogEn["card.newRule"],
    });
    await userEvent.click(
      within(rule).getByRole("button", { name: catalogEn["detail.save"] }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    await userEvent.click(
      screen.getByRole("button", { name: catalogEn["card.newLimit"] }),
    );
    const limit = await screen.findByRole("dialog", {
      name: catalogEn["card.newLimit"],
    });
    await userEvent.type(
      within(limit).getByRole("textbox", {
        name: catalogEn["accountForm.limit"],
      }),
      "1000000",
    );
    await userEvent.click(
      within(limit).getByRole("button", { name: catalogEn["detail.save"] }),
    );
    await waitFor(() => {
      expect(sent).toEqual([
        {
          route: "rule",
          body: {
            effective_from: "2026-11",
            closing_mode: "day",
            closing_day: 5,
            due_day: 12,
            closing_adjustment: "none",
            due_date_adjustment: "following",
            closing_day_assignment: "next",
          },
        },
        {
          route: "limit",
          body: { effective_from: "2026-10-17", amount: money(1000000) },
        },
      ]);
    });
  });

  it("reads each cycle day with its rule for non-business days", async () => {
    await renderApp(`/cards/${cardID}?tab=settings`, { fetch: api() });
    const table = await screen.findByRole("table", {
      name: catalogEn["card.ruleVersions"],
    });
    const month = await within(table).findByRole("rowheader", {
      name: "January 2026",
    });
    const cells = within(month.closest("tr") as HTMLElement).getAllByRole(
      "cell",
    );

    expect(cells.map((cell) => cell.textContent)).toEqual([
      words("card.closingOn", { day: "5" }) + catalogEn[adjustmentLabel.none],
      words("card.dueOn", { day: "12" }) + catalogEn[adjustmentLabel.following],
    ]);
  });

  it("draws no simulation of where a purchase is billed", async () => {
    await renderApp(`/cards/${cardID}?tab=settings`, { fetch: api() });
    await screen.findByRole("button", { name: catalogEn["card.newRule"] });
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual([
      catalogEn["card.appearance"],
      catalogEn["accountForm.billing"],
      catalogEn["accountForm.limitGroup"],
    ]);
  });

  it("asks for a billing cycle when the card has none", async () => {
    await renderApp(`/cards/${cardID}`, {
      fetch: api([], {
        [`GET /api/v1/accounts/${cardID}/billing-cycle-rules`]: () =>
          json(200, { items: [] }),
        [`GET /api/v1/accounts/${cardID}/statements`]: () =>
          json(200, { items: [] }),
        [`GET /api/v1/accounts/${cardID}/statement-placement`]: () =>
          problem(422, "validation_failed"),
      }),
    });
    await userEvent.click(
      await screen.findByRole("button", { name: catalogEn["card.setRule"] }),
    );
    expect(
      await screen.findByRole("dialog", { name: catalogEn["card.newRule"] }),
    ).toBeInTheDocument();
  });

  it("records a purchase in installments", async () => {
    const sent: Sent[] = [];
    await renderApp(`/cards/${cardID}`, { fetch: api(sent) });
    await userEvent.click(
      await screen.findByRole("button", {
        name: catalogEn["card.installmentPurchase"],
      }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByRole("textbox", {
        name: optionalName(catalogEn["installments.description"]),
      }),
      "Geladeira",
    );
    await userEvent.type(
      within(dialog).getByRole("textbox", {
        name: catalogEn["installments.total"],
      }),
      "300000",
    );
    const category = within(dialog).getByRole("combobox", {
      name: catalogEn["installments.category"],
    });
    await userEvent.click(category);
    await userEvent.type(category, "Merc");
    await userEvent.click(
      await screen.findByRole("option", { name: /Mercado/ }),
    );
    await userEvent.click(
      within(dialog).getByRole("combobox", {
        name: catalogEn["installments.count"],
      }),
    );
    await userEvent.click(await screen.findByRole("option", { name: "10" }));
    await userEvent.click(
      within(dialog).getByRole("button", {
        name: catalogEn["installments.submit"],
      }),
    );
    await waitFor(() => {
      expect(sent).toEqual([
        {
          route: "installments",
          body: {
            card_account_id: cardID,
            date: "2026-10-17",
            description: "Geladeira",
            splits: [{ account_id: foodID, amount: money(300000) }],
            installment_count: 10,
          },
        },
      ]);
    });
  });

  it("lists the installment plans billed on the card and opens one", async () => {
    const withPlan = (base: unknown) => ({
      ...(base as object),
      postings: [
        {
          transaction_id: "tx9",
          date: "2026-09-02",
          description: "Geladeira",
          card_role: "charge",
          amount: money(-50000),
          installment: { plan_id: "plan9", number: 2, count: 4 },
        },
      ],
    });
    await renderApp(`/cards/${cardID}?tab=plans`, {
      fetch: api([], {
        [`GET /api/v1/statements/${openStatementID}`]: () =>
          json(200, withPlan(statementFixtures[1])),
        [`GET /api/v1/statements/${closedStatementID}`]: () =>
          json(200, withPlan(statementFixtures[0])),
        "GET /api/v1/installment-plans/plan9": () =>
          json(200, {
            id: "plan9",
            transaction_id: "tx9",
            account_id: cardID,
            status: "active",
            count: 4,
            installments: [
              {
                number: 1,
                statement: "2026-10",
                amount: money(50000),
                reversed: false,
              },
              {
                number: 2,
                statement: "2026-11",
                amount: money(50000),
                reversed: false,
              },
              {
                number: 3,
                statement: "2026-12",
                amount: money(50000),
                reversed: false,
              },
              {
                number: 4,
                statement: "2027-01",
                amount: money(50000),
                reversed: false,
              },
            ],
          }),
      }),
    });
    const table = await screen.findByRole("table", {
      name: catalogEn["plans.list"],
    });
    const row = (await within(table).findByText("Geladeira")).closest("tr");
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(
      cells.getByText(words("plans.progress", { billed: "2", count: "4" })),
    ).toBeInTheDocument();
    // Two installments of R$ 500,00 remain after the open statement of November.
    expect(cells.getByText("R$1,000.00")).toBeInTheDocument();
    await userEvent.click(
      cells.getByRole("button", {
        name: words("plans.openPlan", { name: "Geladeira" }),
      }),
    );
    const drawer = await screen.findByRole("dialog");
    expect(
      await within(drawer).findByRole("table", {
        name: catalogEn["plan.schedule"],
      }),
    ).toBeInTheDocument();
  });

  // On a phone the schedule's three columns fit the sheet only with the short month.
  it("writes the short month in a plan's schedule on a phone", async () => {
    const withPlan = (base: unknown) => ({
      ...(base as object),
      postings: [
        {
          transaction_id: "tx9",
          date: "2026-09-02",
          description: "Geladeira",
          card_role: "charge",
          amount: money(-50000),
          installment: { plan_id: "plan9", number: 2, count: 2 },
        },
      ],
    });
    await renderApp(`/cards/${cardID}?tab=plans`, {
      width: 390,
      fetch: api([], {
        [`GET /api/v1/statements/${openStatementID}`]: () =>
          json(200, withPlan(statementFixtures[1])),
        [`GET /api/v1/statements/${closedStatementID}`]: () =>
          json(200, withPlan(statementFixtures[0])),
        "GET /api/v1/installment-plans/plan9": () =>
          json(200, {
            id: "plan9",
            transaction_id: "tx9",
            account_id: cardID,
            status: "active",
            count: 2,
            installments: [
              {
                number: 1,
                statement: "2026-10",
                amount: money(50000),
                reversed: false,
              },
              {
                number: 2,
                statement: "2026-11",
                amount: money(50000),
                reversed: false,
              },
            ],
          }),
      }),
    });

    await userEvent.click(
      await screen.findByRole("button", { name: /Geladeira/ }),
    );

    const schedule = await within(await screen.findByRole("dialog")).findByRole(
      "table",
      { name: catalogEn["plan.schedule"] },
    );
    expect(within(schedule).getByText("Oct/2026")).toBeInTheDocument();
    expect(within(schedule).queryByText("October 2026")).toBeNull();
  });

  it("finds the plans on the statements around the open one, not the farthest ones", async () => {
    // Installments create statements years ahead; the plan below bills only up to December.
    const future = ["2026-12", "2027-01", "2027-02", "2027-03"].map((ref, i) =>
      statement(`f${String(i)}`, ref, "open"),
    );
    await renderApp(`/cards/${cardID}?tab=plans`, {
      fetch: api([], {
        [`GET /api/v1/accounts/${cardID}/statements`]: () =>
          json(200, { items: [...statementFixtures, ...future] }),
        [`GET /api/v1/statements/${openStatementID}`]: () =>
          json(200, {
            ...statementFixtures[1],
            postings: [
              {
                transaction_id: "tx8",
                date: "2026-10-20",
                description: "Sofá",
                card_role: "charge",
                amount: money(-20000),
                installment: { plan_id: "plan8", number: 2, count: 3 },
              },
            ],
          }),
        [`GET /api/v1/statements/${closedStatementID}`]: () =>
          json(200, { ...statementFixtures[0], postings: [] }),
        ...Object.fromEntries(
          future.map((f) => [
            `GET /api/v1/statements/${f.id}`,
            () => json(200, { ...f, postings: [] }),
          ]),
        ),
        "GET /api/v1/installment-plans/plan8": () =>
          json(200, {
            id: "plan8",
            transaction_id: "tx8",
            account_id: cardID,
            status: "active",
            count: 3,
            installments: [
              {
                number: 1,
                statement: "2026-10",
                amount: money(20000),
                reversed: false,
              },
              {
                number: 2,
                statement: "2026-11",
                amount: money(20000),
                reversed: false,
              },
              {
                number: 3,
                statement: "2026-12",
                amount: money(20000),
                reversed: false,
              },
            ],
          }),
      }),
    });
    const table = await screen.findByRole("table", {
      name: catalogEn["plans.list"],
    });
    expect(await within(table).findByText("Sofá")).toBeInTheDocument();
  });
});

describe("Card tabs on a phone (ADR 027, S5)", () => {
  it("offers the statements and the plans, and shows the statements for a desktop-only tab", async () => {
    await renderApp(`/cards/${cardID}?tab=settings`, {
      width: 390,
      fetch: api(),
    });

    const strip = await screen.findByRole("tablist", {
      name: catalogEn["card.tabs"],
    });
    expect(
      within(strip)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual([catalogEn["card.tab.statements"], catalogEn["card.tab.plans"]]);
    expect(
      within(strip).getByRole("tab", {
        name: catalogEn["card.tab.statements"],
      }),
    ).toHaveAttribute("aria-selected", "true");
  });

  // Spec 2026-11-21-mobile-accounts, MA5: "Closing: date · Due: date" took two lines at 360 px;
  // the month in the row's title holds the year.
  it("reads each statement's closing and due day on one short line", async () => {
    await renderApp(`/cards/${cardID}`, { width: 390, fetch: api() });
    const list = await screen.findByRole("list", {
      name: catalogEn["card.statements"],
    });

    const lines = within(list).getAllByText(
      /^Closes \d{2}\/\d{2} · due \d{2}\/\d{2}$/,
    );

    expect(lines.length).toBeGreaterThan(0);
  });

  it("states a missing billing cycle without the way to the settings", async () => {
    await renderApp(`/cards/${cardID}`, {
      width: 390,
      fetch: api([], {
        [`GET /api/v1/accounts/${cardID}/billing-cycle-rules`]: () =>
          json(200, { items: [] }),
      }),
    });

    expect(
      await screen.findByText(catalogEn["card.ruleMissing"]),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: catalogEn["card.setRule"] }),
    ).toBeNull();
  });
});

function findStack() {
  return screen.findByRole("group", { name: catalogEn["cardFace.stack"] });
}

function faceOf(stack: HTMLElement, digits: string) {
  return within(stack).getByRole("button", { name: new RegExp(digits) });
}
