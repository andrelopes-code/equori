import type { components } from "@/api/schema.gen";
import { statementAmount } from "@/features/cards/model/statement-amount";

type Money = components["schemas"]["Money"];
type Status = components["schemas"]["StatementSummary"]["status"];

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
// term at zero is left out (CA2); the purchases and the total never are. An open statement leaves
// the previous one not yet due out of both its previous balance and its total (A138).
export function receiptTerms(s: {
  opening: Money;
  charges: Money;
  credits: Money;
  payments: Money;
  amount_due: Money;
  open_amount: Money;
  status: Status;
}): ReceiptLine[] {
  const total = statementAmount(s);
  const opening = {
    ...s.opening,
    amount: s.opening.amount - (s.amount_due.amount - total.amount),
  };
  const lines: (ReceiptLine & { kept: boolean })[] = [
    { term: "opening", sign: "", money: opening, kept: false },
    { term: "charges", sign: "+", money: s.charges, kept: true },
    { term: "credits", sign: "−", money: s.credits, kept: false },
    { term: "payments", sign: "−", money: s.payments, kept: false },
    { term: "total", sign: "", money: total, kept: true },
  ];

  return lines
    .filter((line) => line.kept || line.money.amount !== 0)
    .map(({ term, sign, money }) => ({ term, sign, money }));
}
