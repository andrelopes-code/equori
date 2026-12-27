import type { components } from "@/api/schema.gen";

type Change = components["schemas"]["AssistantPreview"]["changes"][number];

export interface ReceiptFields {
  amount: Change["after"];
  // Description, category (or the destination account), account and date, in that order.
  rows: Change[];
}

// With lined, the lines of the transaction state its accounts and categories (A279 AE5).
export function receiptFields(
  changes: readonly Change[],
  lined = false,
): ReceiptFields {
  const find = (field: string) => changes.find((c) => c.field === field);
  const rows = [
    find("description"),
    lined ? undefined : (find("category") ?? find("to_account")),
    lined ? undefined : find("account"),
    find("date"),
  ].filter((change) => change !== undefined);

  return { amount: find("amount")?.after, rows };
}
