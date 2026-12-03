import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { useApi } from "@/api/api-context";
import { accountsQuery, positionsQuery } from "@/features/accounts";
import { valuedBalanceQuery } from "@/features/portfolio/api";
import { withDayResults } from "@/features/portfolio/model/day-result";
import {
  brokerageCashAccounts,
  buildHoldings,
  holdingsSummary,
} from "@/features/portfolio/model/portfolio-holdings";
import { instrumentsQuery } from "@/features/setup";
import { shiftDate } from "@/i18n/format";

// The rows of the portfolio at a date: positions, the brokerage cash and their one total. withDay
// also asks the day before, for the result of the day of each row.
export function useHoldings(
  date: string,
  valueIn: string | undefined,
  withDay = false,
) {
  const api = useApi();
  const positions = useQuery({
    ...positionsQuery(api, date, valueIn),
    enabled: valueIn !== undefined,
  });
  const previous = useQuery({
    ...positionsQuery(api, shiftDate(date, -1), valueIn),
    enabled: withDay && valueIn !== undefined,
  });
  const accounts = useQuery(accountsQuery(api));
  const instruments = useQuery(instrumentsQuery(api));

  const cashAccounts = useMemo(
    () =>
      brokerageCashAccounts(
        accounts.data ?? [],
        instruments.data?.items ?? [],
        date,
      ),
    [accounts.data, instruments.data, date],
  );

  const cash = useQueries({
    queries: cashAccounts.map((a) =>
      valuedBalanceQuery(api, a.id, date, valueIn),
    ),
    combine: (results) => ({
      pending: results.some((r) => r.isPending),
      balances: results.map((r, i) => ({
        accountID: cashAccounts[i]?.id ?? "",
        ...(r.data?.value === undefined ? {} : { balance: r.data.value }),
      })),
    }),
  });

  const holdings = useMemo(() => {
    const rows = buildHoldings({
      positions: positions.data ?? [],
      accounts: accounts.data ?? [],
      instruments: instruments.data?.items ?? [],
      cash: cash.balances,
    });
    const before =
      previous.data === undefined
        ? undefined
        : buildHoldings({
            positions: previous.data,
            accounts: accounts.data ?? [],
            instruments: instruments.data?.items ?? [],
            cash: [],
          });

    return withDayResults(rows, before);
  }, [
    positions.data,
    previous.data,
    accounts.data,
    instruments.data,
    cash.balances,
  ]);
  const summary = useMemo(() => holdingsSummary(holdings), [holdings]);

  const pending =
    valueIn === undefined ||
    positions.isPending ||
    accounts.isPending ||
    instruments.isPending ||
    cash.pending;

  return { holdings, summary, pending, positions, accounts };
}
