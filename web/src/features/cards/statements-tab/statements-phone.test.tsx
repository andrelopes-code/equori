import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Statement } from "@/features/cards/model/statement-groups";
import { StatementsPhone } from "@/features/cards/statements-tab/statements-phone";
import { fakeApi } from "@/testing/fake-api";
import { renderWithRouter } from "@/testing/render-app";

// Spec 2026-12-01-phone-statements-design, PS2, PS4 to PS6.
describe("StatementsPhone", () => {
  it("reads the overdue statement first, then the open one, then the coming ones folded", async () => {
    renderStatements();

    const ongoing = await screen.findByRole("list", {
      name: "Statements in progress",
    });
    const items = within(ongoing).getAllByRole("listitem");

    expect(items.map((item) => item.textContent)).toEqual([
      "October 2026R$1,567.82Overdue since 10/12",
      "December 2026R$2,099.32Closes 12/05 · due 12/12",
      "2 coming statementsR$523.60Installments until Feb 2027",
    ]);
  });

  it("opens the coming statements in place", async () => {
    renderStatements();

    const fold = await screen.findByRole("button", {
      name: /2 coming statements/,
    });

    fireEvent.click(fold);

    expect(fold).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: /January 2027/ }),
      ).toBeInTheDocument();
    });
  });

  it("lists a paid statement in one line under Earlier", async () => {
    renderStatements();

    const earlier = await screen.findByRole("region", { name: "Earlier" });

    expect(within(earlier).getByRole("link").textContent).toBe(
      "September 2026R$3,000.00",
    );
  });
});

function renderStatements() {
  return renderWithRouter(
    <StatementsPhone
      accountId="card"
      statements={[
        statement("2026-09", "paid", { due: 300000 }),
        statement("2026-10", "overdue", { unpaid: 156782 }),
        statement("2026-12", "open", { open: 209932 }),
        statement("2027-01", "open", { open: 26180 }),
        statement("2027-02", "open", { open: 26180 }),
      ]}
      loading={false}
      scale={() => 2}
    />,
    { path: "/", today: "2026-12-01", fetch: fakeApi({}) },
  );
}

function statement(
  reference: string,
  status: Statement["status"],
  amounts: { due?: number; unpaid?: number; open?: number },
): Statement {
  const money = (amount = 0) => ({ amount, currency: "BRL" });
  return {
    id: `id-${reference}`,
    account_id: "card",
    reference,
    closing_date: `${reference}-05`,
    due_date: `${reference}-12`,
    opening: money(),
    charges: money(),
    credits: money(),
    amount_due: money(amounts.due ?? amounts.unpaid),
    payments: money(),
    unpaid: money(amounts.unpaid),
    settled: money(),
    prior_credits: money(),
    early_payments: money(),
    billed_amount: money(),
    open_amount: money(amounts.open),
    status,
    reconciled: false,
  };
}
