import type { components } from "@/api/schema.gen";

type Statement = components["schemas"]["StatementDetail"];

export interface StatementCommands {
  finance: boolean;
  reconcile: boolean;
  facts: boolean;
  pay: boolean;
}

const owing = new Set<Statement["status"]>([
  "closed",
  "partially_paid",
  "overdue",
]);

// The commands a statement's state allows: a statement that owes is financed and, until it is
// reconciled, reconciled; a financed one takes no fact and no payment; a paid one takes no payment.
export function statementCommands(
  s: Pick<Statement, "status" | "reconciled"> | undefined,
): StatementCommands {
  if (s === undefined)
    return { finance: false, reconcile: false, facts: false, pay: false };

  return {
    finance: owing.has(s.status),
    reconcile: owing.has(s.status) && !s.reconciled,
    facts: s.status !== "financed",
    pay: s.status !== "financed" && s.status !== "paid",
  };
}
