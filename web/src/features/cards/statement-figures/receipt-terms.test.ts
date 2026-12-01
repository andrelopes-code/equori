import { describe, expect, it } from "vitest";

import { receiptTerms } from "@/features/cards/statement-figures/receipt-terms";

const money = (amount: number) => ({ amount, currency: "BRL" });

// Spec 2026-12-01-phone-statement-detail-design, SD5 (CA2).
describe("receiptTerms", () => {
  it("adds the purchases to the previous balance and takes the credits and payments away", () => {
    expect(
      receiptTerms({
        opening: money(175149),
        charges: money(235940),
        credits: money(79158),
        payments: money(175149),
        amount_due: money(156782),
      }),
    ).toEqual([
      { term: "opening", sign: "", money: money(175149) },
      { term: "charges", sign: "+", money: money(235940) },
      { term: "credits", sign: "−", money: money(79158) },
      { term: "payments", sign: "−", money: money(175149) },
      { term: "total", sign: "", money: money(156782) },
    ]);
  });

  it("leaves out a term at zero but never the purchases or the total", () => {
    expect(
      receiptTerms({
        opening: money(0),
        charges: money(0),
        credits: money(0),
        payments: money(0),
        amount_due: money(0),
      }).map((t) => t.term),
    ).toEqual(["charges", "total"]);
  });
});
