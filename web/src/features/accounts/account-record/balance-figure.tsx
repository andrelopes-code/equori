import { useQuery } from "@tanstack/react-query";

import { useApi } from "@/api/api-context";
import type { components } from "@/api/schema.gen";
import {
  accountsQuery,
  balanceQuery,
  pendingSettlementsQuery,
} from "@/features/accounts/api";
import { PendingSettlementsPopover } from "@/features/accounts/account-record/pending-settlements-popover";
import { pendingSettlements } from "@/features/accounts/account-record/pending-settlements";
import { subtreeIds } from "@/features/accounts/model/account-tree";
import { useT } from "@/i18n/i18n-provider";
import { useToday } from "@/i18n/today";
import { useMoneyFormat } from "@/privacy/use-money-format";
import { FigureCard } from "@/ui/display/figure-card";

type Account = components["schemas"]["Account"];

interface BalanceFigureProps {
  account: Account;
  scale: (code: string) => number;
}

// The balance at the institution today, and the settlements still to come with the balance after
// them (A275 PS3, PS4).
export function BalanceFigure({ account, scale }: BalanceFigureProps) {
  const t = useT();
  const fmt = useMoneyFormat();
  const api = useApi();
  const today = useToday();
  const booked = useQuery(balanceQuery(api, account.id, today, "booked"));
  const settled = useQuery(balanceQuery(api, account.id, today, "settled"));
  const pending = useQuery(pendingSettlementsQuery(api, account.id, today));
  const accounts = useQuery(accountsQuery(api));

  const groups =
    settled.data === undefined || pending.data === undefined
      ? []
      : pendingSettlements(
          pending.data.items,
          subtreeIds(accounts.data ?? [], account.id),
          today,
          settled.data.balance.amount,
        );
  const after =
    groups.length === 0 || booked.data === undefined
      ? undefined
      : booked.data.balance;
  const own = scale(account.currency);

  return (
    <FigureCard
      label={t("account.figure.balance")}
      value={
        settled.data === undefined
          ? undefined
          : {
              money: settled.data.balance,
              scale: scale(settled.data.balance.currency),
            }
      }
      note={
        after === undefined
          ? t("account.figure.balanceNote")
          : t("account.figure.afterSettlement", {
              amount: fmt.money(after, scale(after.currency)),
            })
      }
      action={
        groups.length === 0 ? undefined : (
          <PendingSettlementsPopover
            groups={groups}
            currency={account.currency}
            scale={own}
            more={pending.data?.next_cursor !== undefined}
          />
        )
      }
      loading={settled.isPending}
    />
  );
}
