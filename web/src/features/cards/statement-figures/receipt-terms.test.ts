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
        open_amount: money(156782),
        status: "closed",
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
        open_amount: money(0),
        status: "closed",
      }).map((t) => t.term),
    ).toEqual(["charges", "total"]);
  });

  it("keeps of an open statement's previous balance only what this cycle paid (A138)", () => {
    expect(
      receiptTerms({
        opening: money(166299),
        charges: money(33690),
        credits: money(0),
        payments: money(20000),
        amount_due: money(179989),
        open_amount: money(33690),
        status: "open",
      }),
    ).toEqual([
      { term: "opening", sign: "", money: money(20000) },
      { term: "charges", sign: "+", money: money(33690) },
      { term: "payments", sign: "−", money: money(20000) },
      { term: "total", sign: "", money: money(33690) },
    ]);
  });
});
