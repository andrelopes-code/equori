import { useCallback } from "react";

import type { MessageKey } from "@/i18n/catalog.en";
import { useT } from "@/i18n/i18n-provider";

const systemWords: Record<string, MessageKey> = {
  opening_balances: "system.opening_balances",
  adjustments: "system.adjustments",
  transfers_in_transit: "system.transfers_in_transit",
  uncategorized_expense: "system.uncategorized_expense",
  uncategorized_income: "system.uncategorized_income",
  yield: "system.yield",
  discounts: "system.discounts",
  interest: "system.interest",
  taxes: "system.taxes",
  fees: "system.fees",
  realized_gains: "system.realized_gains",
  realized_losses: "system.realized_losses",
};

// The words for a system account by its role, in the reader's language: the stored name is the
// server's. Undefined for an account the member named.
export function useSystemName(): (
  role: string | undefined,
) => string | undefined {
  const t = useT();

  return useCallback(
    (role) => {
      const key = role === undefined ? undefined : systemWords[role];

      return key === undefined ? undefined : t(key);
    },
    [t],
  );
}
