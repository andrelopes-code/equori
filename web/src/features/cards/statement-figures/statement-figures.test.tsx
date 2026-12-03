import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { components } from "@/api/schema.gen";
import { StatementFigures } from "@/features/cards/statement-figures/statement-figures";
import { money, statement } from "@/testing/account-api";
import { fakeApi } from "@/testing/fake-api";
import { expectNoAmounts, hideAmounts } from "@/testing/privacy";
import { renderWithProviders } from "@/testing/render-app";
import { setViewport } from "@/testing/viewport";

type Statement = components["schemas"]["StatementDetail"];

// Spec 2026-12-01-phone-statement-detail-design, SD1 to SD5; it amends the bill line of A89 and
// CA2, CA3 of spec 2026-11-21-mobile-statement. The demo shape: R$ 1,326.09 owed before,
// R$ 336.90 charged, nothing credited or paid.
const demo = {
  opening: money(132609),
  charges: money(33690),
  amount_due: money(166299),
  unpaid: money(166299),
};

describe("StatementFigures", () => {
  afterEach(() => {
    setViewport(1440);
  });

  it("draws the total and what is still owed as peer figures (SD1)", () => {
    renderFigures(demo);

    expect(figure("Statement total")).toHaveTextContent("R$1,662.99");
    expect(figure("Still owed")).toHaveTextContent("R$1,662.99");
    expect(
      screen.queryByRole("group", { name: "The bank reports" }),
    ).toBeNull();
  });

  it.each([
    ["closed", "Due on 10/25/2026"],
    ["paid", "Paid"],
    ["open", "Closes on 10/05/2026"],
  ])("says a %s statement stands as %s (SD2)", (status, note) => {
    renderFigures({ ...demo, status });

    expect(figure("Statement total")).toHaveTextContent(note);
  });

  it("writes the institution's minimum under what is still owed (SD3)", () => {
    renderFigures({
      ...demo,
      payments: money(20000),
      unpaid: money(146299),
      institution: {
        source: "aggregator",
        due_date: "2026-10-25",
        total: money(166299),
        minimum: money(20000),
      },
      amount_difference: money(0),
    });

    expect(figure("Still owed")).toHaveTextContent("R$1,462.99");
    expect(figure("Still owed")).toHaveTextContent("Minimum payment R$200.00");
  });

  it("says there is nothing to pay once the statement is paid (SD3)", () => {
    renderFigures({ ...demo, status: "paid", unpaid: money(0) });

    expect(figure("Still owed")).toHaveTextContent("Nothing to pay");
  });

  it("flags an overdue statement in what is still owed (SD3)", () => {
    renderFigures({ ...demo, status: "overdue" });

    expect(figure("Still owed")).toHaveAttribute("data-attention", "danger");
    expect(figure("Still owed")).toHaveTextContent("Overdue since 10/25/2026");
  });

  it.each([
    [0, "Matches the total", undefined],
    [-3701, "Differs by −R$37.01", "warning"],
  ])(
    "says whether the bank's total matches, difference %s (SD4)",
    (difference, note, attention) => {
      renderFigures({
        ...demo,
        institution: {
          source: "aggregator",
          due_date: "2026-10-25",
          total: money(166299 - difference),
          minimum: money(20000),
        },
        amount_difference: money(difference),
      });

      expect(figure("The bank reports")).toHaveTextContent(note);
      if (attention === undefined)
        expect(figure("The bank reports")).not.toHaveAttribute(
          "data-attention",
        );
      else
        expect(figure("The bank reports")).toHaveAttribute(
          "data-attention",
          attention,
        );
    },
  );

  it("lays the arithmetic out as a receipt, open on a desk (SD5)", () => {
    renderFigures({
      ...demo,
      payments: money(20000),
      amount_due: money(146299),
    });

    const trigger = screen.getByRole("button", {
      name: "How the total adds up",
    });
    const rows = within(
      screen.getByRole("list", { name: "How the total adds up" }),
    )
      .getAllByRole("listitem")
      .map((row) => row.textContent);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(rows).toEqual([
      "Previous statement's balanceR$1,326.09",
      "Purchases and charges+R$336.90",
      "Payments−R$200.00",
      "Statement totalR$1,462.99",
    ]);
  });

  it("leaves the previous statement not yet due out of an open statement (A138)", () => {
    renderFigures({ ...demo, status: "open", open_amount: money(33690) });

    const rows = within(
      screen.getByRole("list", { name: "How the total adds up" }),
    )
      .getAllByRole("listitem")
      .map((row) => row.textContent);

    expect(figure("Statement total")).toHaveTextContent("R$336.90");
    expect(figure("Still owed")).toHaveTextContent("R$336.90");
    expect(rows).toEqual([
      "Purchases and charges+R$336.90",
      "Statement totalR$336.90",
    ]);
  });

  it("folds the receipt on a phone (SD5)", () => {
    setViewport(390);

    renderFigures(demo);

    expect(
      screen.getByRole("button", { name: "How the total adds up" }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("masks every amount", () => {
    hideAmounts();
    const { container } = renderFigures({
      ...demo,
      credits: money(5000),
      payments: money(20000),
      unpaid: money(146299),
    });

    expectNoAmounts(container, ["1,326.09", "336.90", "1,662.99", "1,462.99"]);
  });
});

function figure(name: string): HTMLElement {
  return screen.getByRole("group", { name });
}

function renderFigures(over: Record<string, unknown>) {
  const detail = {
    ...statement("s1", "2026-10", "closed", {
      closing_date: "2026-10-05",
      due_date: "2026-10-25",
    }),
    postings: [],
    ...over,
  } as unknown as Statement;

  return renderWithProviders(
    <StatementFigures statement={detail} scale={() => 2} />,
    { fetch: fakeApi({}) },
  );
}
