import { Chart } from "@slotted/react/chart";
import type { ChartSeries } from "@slotted/core/chart";
import { Segment, SegmentedControl } from "@slotted/react/segmented-control";
import { useQuery } from "@tanstack/react-query";
import { memo, useMemo } from "react";

import { useApi } from "@/api/api-context";
import type { components } from "@/api/schema.gen";
import {
  accountsQuery,
  pendingSettlementsQuery,
  projectionQuery,
  seriesQuery,
} from "@/features/accounts/api";
import type { Range } from "@/features/accounts/model/account-search";
import { projectionDays } from "@/features/accounts/account-record/account-figures";
import { pendingSettlements } from "@/features/accounts/account-record/pending-settlements";
import { balanceChartRows } from "@/features/accounts/balance-chart/balance-chart-rows";
import { subtreeIds } from "@/features/accounts/model/account-tree";
import { formatDayMonth, shiftDate } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useToday } from "@/i18n/today";
import { compactQuery, useMediaQuery } from "@/ui/runtime/use-media-query";

import { useMoneyFormat } from "@/privacy/use-money-format";

type Account = components["schemas"]["Account"];

// The balance day by day over the range, then the balance the schedules lead to, dashed, up to
// 30 days ahead; a line marks today between the two.
// Memoised: a tab switch changes the address, and the figures and the chart above the tabs
// do not depend on it, so they skip that render.
export const BalanceChart = memo(function BalanceChart({
  account,
  range,
  onRange,
  scale,
}: {
  account: Account;
  range: Range;
  onRange: (range: Range) => void;
  scale: number;
}) {
  const t = useT();
  const compact = useMediaQuery(compactQuery);
  const [locale] = useAppLocale();
  const fmt = useMoneyFormat();
  const api = useApi();
  const today = useToday();
  const from = shiftDate(today, -(range - 1));
  // A275 PS7: the line is the balance at the institution, as the figure Balance above it.
  const series = useQuery(seriesQuery(api, account.id, from, today, "settled"));
  const leaf = account.class === "asset" || account.class === "liability";
  const projection = useQuery({
    ...projectionQuery(api, account.id, shiftDate(today, projectionDays)),
    enabled: leaf && account.closed_on === undefined,
  });
  const pending = useQuery(pendingSettlementsQuery(api, account.id, today));
  const accounts = useQuery(accountsQuery(api));

  const settlements = useMemo(
    () =>
      pendingSettlements(
        pending.data?.items ?? [],
        subtreeIds(accounts.data ?? [], account.id),
        today,
        0,
      ).map((group) => ({
        date: group.date,
        amount: group.rows.reduce((sum, row) => sum + row.amount, 0),
      })),
    [pending.data, accounts.data, account.id, today],
  );
  const data = useMemo(
    () =>
      balanceChartRows(
        series.data?.items ?? [],
        projection.data,
        today,
        shiftDate(today, projectionDays),
        settlements,
      ).map((row) => ({ ...row, label: formatDayMonth(row.date, locale) })),
    [series.data, projection.data, today, locale, settlements],
  );

  const money = (value: number) =>
    fmt.money({ amount: value, currency: account.currency }, scale);
  const chartSeries: ChartSeries<
    "label" | "date" | "balance" | "projection"
  >[] = [
    {
      id: "balance",
      kind: "line",
      field: "balance",
      label: t("account.chart.balance"),
      format: money,
    },
    {
      id: "projection",
      kind: "line",
      field: "projection",
      label: t("account.chart.projection"),
      stroke: "dashed",
      format: money,
    },
  ];
  return (
    <Chart
      variant="card"
      size="sm"
      loading={series.isPending}
      title={t("account.chart.title")}
      data={data}
      series={chartSeries}
      x={{ field: "label" }}
      y={{ format: money }}
      actionsPlacement={compact ? "below" : "inline"}
      annotations={[
        {
          kind: "line",
          axis: "x",
          value: formatDayMonth(today, locale),
          label: t("account.chart.today"),
        },
      ]}
      actions={
        <SegmentedControl
          size="sm"
          fullWidth={compact}
          aria-label={t("account.chart.range")}
          value={String(range)}
          onValueChange={(value) => {
            const next = Number(value);
            if (next === 30 || next === 90 || next === 365) onRange(next);
          }}
        >
          <Segment value="30">
            {t(compact ? "account.chart.daysShort" : "account.chart.days", {
              count: 30,
            })}
          </Segment>
          <Segment value="90">
            {t(compact ? "account.chart.daysShort" : "account.chart.days", {
              count: 90,
            })}
          </Segment>
          <Segment value="365">
            {t(compact ? "account.chart.yearShort" : "account.chart.year")}
          </Segment>
        </SegmentedControl>
      }
    />
  );
});
