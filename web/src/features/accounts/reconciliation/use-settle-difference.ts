import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "@/api/api-context";
import { ProblemError, errorText } from "@/api/problem";
import {
  reconciliationQuery,
  useResolveAssertion,
} from "@/features/accounts/api";
import { assertionOutcome } from "@/features/accounts/reconciliation/assertion-result";
import type { AssertionOutcome } from "@/features/accounts/reconciliation/assertion-result";
import type { Resolution } from "@/features/accounts/reconciliation/open-difference-alert";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

// The recorded balance of an account that waits, its resolution and what the last one did.
export function useSettleDifference(
  accountId: string,
  scale: (code: string) => number,
) {
  const t = useT();
  const fmt = useMoneyFormat();
  const status = useQuery(reconciliationQuery(useApi(), accountId));
  const resolve = useResolveAssertion();

  const [outcome, setOutcome] = useState<AssertionOutcome | null>(null);
  const [remains, setRemains] = useState<string | null>(null);

  const open = status.data?.open_difference;

  async function explain(caught: unknown) {
    if (
      caught instanceof ProblemError &&
      caught.problem.code === "difference_remains"
    ) {
      // ER-02: the status is read again before the message says what is left.
      const fresh = await status.refetch();
      const left = fresh.data?.open_difference?.difference;

      setRemains(
        left === undefined
          ? errorText(caught, t)
          : t("reconciliation.remains", {
              amount: fmt.money(left, scale(left.currency)),
            }),
      );
      return;
    }

    setRemains(errorText(caught, t));
  }

  function settle(resolution: Resolution) {
    if (open === undefined) return;

    // A balance that already matched had no difference for a transaction to cover.
    const matched = open.difference.amount === 0;

    setRemains(null);
    resolve
      .mutateAsync({ id: open.assertion_id, resolution })
      .then((result) => {
        setOutcome(
          matched
            ? { kind: "reconciled", difference: result.difference }
            : assertionOutcome(result),
        );
      })
      .catch(explain);
  }

  return {
    last: status.data?.last_reconciled_on,
    open,
    outcome,
    setOutcome,
    remains,
    pending: resolve.isPending ? resolve.variables.resolution : undefined,
    settle,
  };
}
