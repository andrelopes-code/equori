import { useQuery } from "@tanstack/react-query";

import { useApi } from "@/api/api-context";
import type { components } from "@/api/schema.gen";
import { reconciliationQuery } from "@/features/accounts/api";
import { openDifferenceTag } from "@/features/accounts/model/open-difference-tag";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

type Account = components["schemas"]["Account"];

// The one status a row writes: the balance that waits against the institution, in the warning
// tone (spec 2026-12-01-phone-accounts-design, PA7). A card agrees statement by statement and a
// parent through its sub-accounts, so neither asks; an account in agreement says nothing.
export function useRowException(
  account: Account,
  asks: boolean,
  scale: (code: string) => number,
): string | undefined {
  const t = useT();
  const fmt = useMoneyFormat();
  const enabled = asks && account.kind !== "credit_card";
  const status = useQuery({
    ...reconciliationQuery(useApi(), account.id),
    enabled,
  });

  const open = enabled ? status.data?.open_difference : undefined;

  if (open === undefined) return undefined;

  return openDifferenceTag(
    open,
    (money) => fmt.money(money, scale(money.currency)),
    t,
  );
}
