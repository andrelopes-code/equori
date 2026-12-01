import { describe, expect, it } from "vitest";

import type { components } from "@/api/schema.gen";
import { planSections } from "@/features/cards/plans-tab/plan-sections";

type InstallmentPlan = components["schemas"]["InstallmentPlan"];

// Spec 2026-12-01-phone-plans-design, PP1 and PP2.
describe("planSections", () => {
  it("runs a plan with installments still to bill, the one that ends first on top (PP1)", () => {
    const sections = planSections(
      ["long", "short", "done"],
      [
        plan("active", 24, 26180, "2026-12"),
        plan("active", 12, 38900, "2026-02"),
        plan("active", 3, 10000, "2026-10"),
      ],
      "2026-12",
    );

    expect(sections.running.map((e) => [e.id, e.billed, e.progress])).toEqual([
      ["short", 11, 91.7],
      ["long", 1, 4.2],
    ]);
    expect(sections.running[0]?.remaining).toEqual({
      amount: 38900,
      currency: "BRL",
    });
    expect(sections.ended.map((e) => e.id)).toEqual(["done"]);
  });

  it("ends an anticipated or cancelled plan (PP2)", () => {
    const sections = planSections(
      ["anticipated", "cancelled"],
      [
        plan("anticipated", 12, 79162, "2026-01"),
        plan("cancelled", 6, 5000, "2026-11"),
      ],
      "2026-12",
    );

    expect(sections.running).toEqual([]);
    expect(sections.ended.map((e) => e.id)).toEqual([
      "anticipated",
      "cancelled",
    ]);
  });

  it("leaves out a plan not read yet", () => {
    const sections = planSections(["a"], [undefined], "2026-12");

    expect(sections).toEqual({ running: [], ended: [] });
  });
});

// A plan of `count` installments of `each`, the first on `first`; reversed after the open month
// when anticipated or cancelled.
function plan(
  status: InstallmentPlan["status"],
  count: number,
  each: number,
  first: string,
): InstallmentPlan {
  const [year = 0, month = 1] = first.split("-").map(Number);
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
