import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { components } from "@/api/schema.gen";
import { planSections } from "@/features/cards/plans-tab/plan-sections";
import { PlansPhone } from "@/features/cards/plans-tab/plans-phone";
import { fakeApi } from "@/testing/fake-api";
import { renderWithProviders } from "@/testing/render-app";

type InstallmentPlan = components["schemas"]["InstallmentPlan"];

// Spec 2026-12-01-phone-plans-design, PP1 to PP5.
describe("PlansPhone", () => {
  it("writes a running plan's installment line and opens the plan from the row", () => {
    const onOpen = vi.fn();
    renderPlans(onOpen);

    const running = screen.getByRole("region", { name: "Running" });
    const row = within(running).getByRole("button");

    expect(row.textContent).toBe(
      "Car insuranceR$261.804 of 10 · R$1,570.80 left",
    );

    fireEvent.click(row);

    expect(onOpen).toHaveBeenCalledWith("insurance");
  });

  it("lists an anticipated plan under Ended", () => {
    renderPlans(vi.fn());

    const ended = screen.getByRole("region", { name: "Ended" });

    expect(within(ended).getByRole("button").textContent).toBe(
      "LaptopR$791.62Brought forward",
    );
  });
});

function renderPlans(onOpen: (id: string) => void) {
  const names: Record<string, string> = {
    insurance: "Car insurance",
    laptop: "Laptop",
  };
  return renderWithProviders(
    <PlansPhone
      sections={planSections(
        ["laptop", "insurance"],
        [
          plan("anticipated", 12, 79162, 2026, 1),
          plan("active", 10, 26180, 2026, 9),
        ],
        "2026-12",
      )}
      loading={false}
      name={(id) => names[id] ?? ""}
      scale={() => 2}
      onOpen={onOpen}
    />,
    { fetch: fakeApi({}) },
  );
}

function plan(
  status: InstallmentPlan["status"],
  count: number,
  each: number,
  year: number,
  month: number,
): InstallmentPlan {
  return {
    id: "p",
    transaction_id: "t",
    account_id: "card",
    status,
    count,
    installments: Array.from({ length: count }, (_, i) => {
      const index = year * 12 + month - 1 + i;
      const statement = `${String(Math.floor(index / 12))}-${String((index % 12) + 1).padStart(2, "0")}`;
      return {
        number: i + 1,
        statement,
        amount: { amount: each, currency: "BRL" },
        reversed: status !== "active" && statement > "2026-12",
      };
    }),
  };
}
