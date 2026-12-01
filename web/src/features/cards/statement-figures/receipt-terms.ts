import type { components } from "@/api/schema.gen";

type Money = components["schemas"]["Money"];

export type ReceiptTerm =
  "opening" | "charges" | "credits" | "payments" | "total";

export interface ReceiptLine {
  term: ReceiptTerm;
  // The sign the amount carries in the receipt: the previous balance and the total carry none.
  sign: "" | "+" | "−";
  money: Money;
}

// The receipt of a statement's total (spec 2026-12-01-phone-statement-detail-design, SD5): the
// previous balance, plus the purchases, less the credits and the payments, gives the total. A
// term at zero is left out (CA2); the purchases and the total never are.
export function receiptTerms(s: {
  opening: Money;
  charges: Money;
  credits: Money;
  payments: Money;
  amount_due: Money;
}): ReceiptLine[] {
  const lines: (ReceiptLine & { kept: boolean })[] = [
    { term: "opening", sign: "", money: s.opening, kept: false },
    { term: "charges", sign: "+", money: s.charges, kept: true },
    { term: "credits", sign: "−", money: s.credits, kept: false },
    { term: "payments", sign: "−", money: s.payments, kept: false },
    { term: "total", sign: "", money: s.amount_due, kept: true },
  ];

  return lines
    .filter((line) => line.kept || line.money.amount !== 0)
    .map(({ term, sign, money }) => ({ term, sign, money }));
}
