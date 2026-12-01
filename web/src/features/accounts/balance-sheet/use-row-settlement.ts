import { useQuery } from "@tanstack/react-query";

import { useApi } from "@/api/api-context";
import type { components } from "@/api/schema.gen";
import {
  pendingSettlements,
  type PendingGroup,
} from "@/features/accounts/account-record/pending-settlements";
import { balanceQuery, pendingSettlementsQuery } from "@/features/accounts/api";
import { useToday } from "@/i18n/today";

type Account = components["schemas"]["Account"];
type Money = components["schemas"]["Money"];

export interface RowSettlement {
  // The balance at the institution today.
  settled: Money;
  // The balance after every listed settlement.
  after: Money;
  groups: PendingGroup[];
  more: boolean;
}

// The settlements of an account without sub-accounts when the list shows today (A275 PS6): one
// list of the book's pending transactions serves every row; the settled balance is read only for
// a row with a pending posting. A parent's amount values its positions, so it keeps it.
export function useRowSettlement(
  account: Account,
  date: string,
  parent: boolean,
): RowSettlement | undefined {
  const api = useApi();
  const today = useToday();
  const shown = date === today && !parent;
  const pending = useQuery({
    ...pendingSettlementsQuery(api, undefined, today),
    enabled: shown,
  });

  const items = shown ? (pending.data?.items ?? []) : [];
  const ids = new Set([account.id]);
  const open = pendingSettlements(items, ids, today, 0).length > 0;
  const settled = useQuery({
    ...balanceQuery(api, account.id, today, "settled"),
    enabled: open,
  });

  if (!open || settled.data === undefined) return undefined;

  const balance = settled.data.balance;
  const groups = pendingSettlements(items, ids, today, balance.amount);
  const last = groups.at(-1)?.balance ?? balance.amount;

  return {
    settled: balance,
    after: { amount: last, currency: balance.currency },
    groups,
    more: pending.data?.next_cursor !== undefined,
  };
}
