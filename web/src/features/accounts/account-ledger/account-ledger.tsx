import { Button } from "@slotted/react/button";
import { Glyph, Icon } from "@slotted/react/icon";
import { Inline } from "@slotted/react/inline";
import { Link } from "@slotted/react/link";
import { Stack } from "@slotted/react/stack";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableColumnHeader,
  TableContent,
  TableEmpty,
  TableGroupRow,
  TableHead,
  TableLoader,
  TableRow,
  TableRowHeader,
} from "@slotted/react/table";
import { Text } from "@slotted/react/typography";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Fragment, useMemo } from "react";

import { useApi } from "@/api/api-context";
import type { components } from "@/api/schema.gen";
import styles from "@/features/accounts/account-ledger/account-ledger.module.css";
import { AccountLedgerList } from "@/features/accounts/account-ledger/account-ledger-list";
import { isUncategorizedRole, useCategoryEntries } from "@/features/categories";
import type { AccountSearch } from "@/features/accounts/model/account-search";
import {
  accountTransactionsQuery,
  accountsQuery,
  balanceQuery,
} from "@/features/accounts/api";
import {
  ledgerRows,
  runningBalances,
} from "@/features/accounts/account-ledger/running-balance";
import type { LedgerRow } from "@/features/accounts/account-ledger/running-balance";
import { payeesQuery } from "@/features/setup";
import { transactionTitle } from "@/features/transactions";
import type { MessageKey } from "@/i18n/catalog.en";
import { formatDayHeader, shiftDate } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useToday } from "@/i18n/today";
import { TitleTag } from "@/ui/display/title-tag";
import { PeriodControl } from "@/ui/navigation/period-control";
import { compactQuery, useMediaQuery } from "@/ui/runtime/use-media-query";
import { routeTo } from "@/ui/navigation/route-to";
import { useMoneyFormat } from "@/privacy/use-money-format";

type Account = components["schemas"]["Account"];

const statusLabel: Record<LedgerRow["status"], MessageKey> = {
  pending: "posting.status.pending",
  cleared: "posting.status.cleared",
  reconciled: "posting.status.reconciled",
};

const statusGlyph = {
  pending: "clock",
  cleared: "check",
  reconciled: "lock",
} as const;

// LG-01, LG-02: each movement of the account with its signed change, what it was and where the
// money went, its state, and — where the account is one position — the balance it left.
export function AccountLedger({
  account,
  descendants,
  search,
  scale,
}: {
  account: Account;
  descendants: Account[];
  search: AccountSearch;
  scale: (code: string) => number;
}) {
  const t = useT();
  const [locale] = useAppLocale();
  const fmt = useMoneyFormat();
  const api = useApi();
  const today = useToday();
  const compact = useMediaQuery(compactQuery);
  const navigate = useNavigate();
  const to = search.to ?? today;
  const from = search.from ?? shiftDate(to, -89);
  const leaf = descendants.length === 0;
  const pages = useInfiniteQuery(
    accountTransactionsQuery(api, account.id, from, to),
  );
  const closing = useQuery({
    ...balanceQuery(api, account.id, to, "booked"),
    enabled: leaf,
  });
  const accounts = useQuery(accountsQuery(api));
  const payees = useQuery(payeesQuery(api));
  const accountsById = useMemo(
    () => new Map((accounts.data ?? []).map((a) => [a.id, a])),
    [accounts.data],
  );
  const names = useMemo(
    () => new Map((accounts.data ?? []).map((a) => [a.id, a.name])),
    [accounts.data],
  );
  const categoryEntries = useCategoryEntries(accounts.data);
  const categoriesById = useMemo(
    () => new Map(categoryEntries.map((c) => [c.id, c])),
    [categoryEntries],
  );
  const uncategorizedIds = useMemo(
    () =>
      new Set(
        (accounts.data ?? [])
          .filter((a) => isUncategorizedRole(a.system_role))
          .map((a) => a.id),
      ),
    [accounts.data],
  );
  const payeeNames = useMemo(
    () => new Map((payees.data ?? []).map((p) => [p.id, p.name])),
    [payees.data],
  );

  const rows = useMemo(() => {
    const transactions = (pages.data?.pages ?? []).flatMap(
      (page) => page.items,
    );
    const ids = new Set([account.id, ...descendants.map((d) => d.id)]);
    return ledgerRows(transactions, ids).sort((a, b) =>
      a.date === b.date ? 0 : a.date < b.date ? 1 : -1,
    );
  }, [pages.data, account.id, descendants]);
  const balances =
    leaf && closing.data !== undefined
      ? runningBalances(rows, closing.data.balance.amount)
      : undefined;
  const days = useMemo(() => {
    const byDay = new Map<string, LedgerRow[]>();
    for (const row of rows)
      byDay.set(row.date, [...(byDay.get(row.date) ?? []), row]);
    return [...byDay.entries()];
  }, [rows]);
  const columns = leaf ? 5 : 4;
  const titleOf = (row: LedgerRow) => {
    const tx = row.transaction;
    const payee =
      tx.payee_id === undefined ? undefined : payeeNames.get(tx.payee_id);
    return (
      transactionTitle(tx, t, { payee, accounts: accountsById }) ||
      t("ledger.untitled")
    );
  };
  const dayLabel = (day: string) =>
    formatDayHeader(day, today, locale, {
      today: t("day.today"),
      yesterday: t("day.yesterday"),
    });
  const dayEnd = (dayRows: LedgerRow[]) => {
    const currency = dayRows[0]?.currency ?? account.currency;
    return fmt.signed(
      { amount: dayRows.reduce((sum, r) => sum + r.amount, 0), currency },
      scale(currency),
    );
  };
  const money = (amount: number, currency: string) =>
    fmt.money({ amount, currency }, scale(currency));

  return (
    <Stack gap={4}>
      <Inline justify="between" gap={4}>
        <PeriodControl
          value={{ from, to }}
          onChange={(period) => {
            void navigate({
              to: "/accounts/$id",
              params: { id: account.id },
              search: (() => {
                const next: AccountSearch = { ...search };
                delete next.from;
                delete next.to;
                return period === undefined ? next : { ...next, ...period };
              })(),
              replace: true,
            });
          }}
        />
      </Inline>
      {compact ? (
        <AccountLedgerList
          days={days}
          loading={pages.isPending}
          categories={categoriesById}
          uncategorized={uncategorizedIds}
          title={titleOf}
          counterparts={(row) =>
            row.counterparts
              .map((id) => names.get(id) ?? t("ledger.unknownAccount"))
              .join(", ")
          }
          amount={(row) =>
            fmt.signed(
              {
                amount: row.voided
                  ? row.transaction.postings
                      .filter((p) => p.account_id === account.id)
                      .reduce((sum, p) => sum + p.amount.amount, 0)
                  : row.amount,
                currency: row.currency,
              },
              scale(row.currency),
            )
          }
          balance={(row) => {
            const left = balances?.get(row.id);
            return left === undefined
              ? undefined
              : money(left, account.currency);
          }}
          dayEnd={dayEnd}
          dayLabel={dayLabel}
        />
      ) : (
        <Table
          columns={columns}
          variant="framed"
          loading={pages.isFetching && !pages.isPending}
        >
          <TableContent>
            <TableCaption>{t("ledger.caption")}</TableCaption>
            <TableHead>
              <TableRow>
                <TableColumnHeader>{t("ledger.movement")}</TableColumnHeader>
                <TableColumnHeader>{t("ledger.other")}</TableColumnHeader>
                <TableColumnHeader>{t("ledger.status")}</TableColumnHeader>
                <TableColumnHeader numeric>
                  {t("ledger.amount")}
                </TableColumnHeader>
                {leaf && (
                  <TableColumnHeader numeric>
                    {t("ledger.balanceAfter")}
                  </TableColumnHeader>
                )}
              </TableRow>
            </TableHead>
            {pages.isPending ? (
              <TableLoader skeletonRows={8} />
            ) : (
              <TableBody>
                {rows.length === 0 && (
                  <TableEmpty>{t("ledger.empty")}</TableEmpty>
                )}
                {days.map(([day, dayRows]) => {
                  const net = dayRows.reduce((sum, r) => sum + r.amount, 0);
                  const currency = dayRows[0]?.currency ?? account.currency;
                  return (
                    <Fragment key={day}>
                      <TableGroupRow
                        end={fmt.signed(
                          { amount: net, currency },
                          scale(currency),
                        )}
                      >
                        {formatDayHeader(day, today, locale, {
                          today: t("day.today"),
                          yesterday: t("day.yesterday"),
                        })}
                      </TableGroupRow>
                      {dayRows.map((row) => {
                        const tx = row.transaction;
                        const title = titleOf(row);
                        const balance = balances?.get(row.id);
                        return (
                          <TableRow
                            key={row.id}
                            value={row.id}
                            onAction={() => {
                              void navigate({
                                to: "/transactions/$id",
                                params: { id: row.id },
                              });
                            }}
                          >
                            <TableRowHeader>
                              <Stack gap={0}>
                                <Inline gap={4}>
                                  <Link
                                    variant="neutral"
                                    underline="hover"
                                    render={routeTo({
                                      to: "/transactions/$id",
                                      params: { id: row.id },
                                    })}
                                  >
                                    <span
                                      className={
                                        row.voided ? styles.voided : undefined
                                      }
                                    >
                                      {title}
                                    </span>
                                  </Link>
                                  {row.voided && (
                                    <TitleTag tone="secondary">
                                      {t("ledger.voided")}
                                    </TitleTag>
                                  )}
                                </Inline>
                                {tx.payee_id !== undefined &&
                                  tx.description !== "" && (
                                    <Text size="xs" tone="muted">
                                      {tx.description}
                                    </Text>
                                  )}
                              </Stack>
                            </TableRowHeader>
                            <TableCell>
                              <Text size="sm" tone="muted">
                                {row.counterparts
                                  .map(
                                    (id) =>
                                      names.get(id) ??
                                      t("ledger.unknownAccount"),
                                  )
                                  .join(", ")}
                              </Text>
                            </TableCell>
                            <TableCell>
                              <span
                                role="img"
                                aria-label={t(statusLabel[row.status])}
                                title={t(statusLabel[row.status])}
                              >
                                <Icon size="sm">
                                  <Glyph name={statusGlyph[row.status]} />
                                </Icon>
                              </span>
                            </TableCell>
                            <TableCell numeric>
                              <Text
                                size="sm"
                                weight="semibold"
                                className={
                                  row.voided
                                    ? styles.voided
                                    : row.amount > 0
                                      ? styles.positive
                                      : undefined
                                }
                              >
                                {fmt.signed(
                                  {
                                    amount: row.voided
                                      ? row.transaction.postings
                                          .filter(
                                            (p) => p.account_id === account.id,
                                          )
                                          .reduce(
                                            (s, p) => s + p.amount.amount,
                                            0,
                                          )
                                      : row.amount,
                                    currency: row.currency,
                                  },
                                  scale(row.currency),
                                )}
                              </Text>
                            </TableCell>
                            {leaf && (
                              <TableCell numeric>
                                <Text size="sm">
                                  {balance === undefined
                                    ? ""
                                    : money(balance, account.currency)}
                                </Text>
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </TableBody>
            )}
          </TableContent>
        </Table>
      )}
      {pages.hasNextPage && (
        <div>
          <Button
            variant="outline"
            tone="secondary"
            fullWidth={compact}
            loading={pages.isFetchingNextPage}
            onClick={() => void pages.fetchNextPage()}
          >
            {t("ledger.more")}
          </Button>
        </div>
      )}
      <Text size="sm" tone="muted">
        {leaf ? t("ledger.balanceNote") : t("ledger.parentNote")}
      </Text>
    </Stack>
  );
}
