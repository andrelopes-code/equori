import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableColumnHeader,
  TableContent,
  TableHead,
  TableRow,
} from "@slotted/react/table";
import { Tag } from "@slotted/react/tag";

import type { components } from "@/api/schema.gen";
import type { MessageKey } from "@/i18n/catalog.en";
import { useSystemName } from "@/features/categories";
import { OriginalAmount } from "@/features/transactions/transaction-detail/original-amount";
import { formatDate, formatReferenceMonth } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

type Account = components["schemas"]["Account"];
type Posting = components["schemas"]["Posting"];

const statusWords: Record<NonNullable<Posting["status"]>, MessageKey> = {
  pending: "posting.status.pending",
  cleared: "posting.status.cleared",
  reconciled: "posting.status.reconciled",
};

const statusTone = {
  pending: "warning",
  cleared: "secondary",
  reconciled: "success",
} as const;

// A transaction holds a handful of postings: a bounded set, so a table (LP-14).
export function PostingsTable({
  postings,
  accounts,
  scale,
}: {
  postings: readonly Posting[];
  accounts: Map<string, Account>;
  scale: (code: string) => number;
}) {
  const t = useT();
  const systemName = useSystemName();
  const [locale] = useAppLocale();
  const fmt = useMoneyFormat();
  return (
    <Table columns={5} variant="framed">
      <TableContent>
        <TableCaption>{t("postings.caption")}</TableCaption>
        <TableHead>
          <TableRow>
            <TableColumnHeader>{t("postings.account")}</TableColumnHeader>
            <TableColumnHeader numeric>
              {t("postings.amount")}
            </TableColumnHeader>
            <TableColumnHeader>{t("postings.status")}</TableColumnHeader>
            <TableColumnHeader>{t("postings.settled")}</TableColumnHeader>
            <TableColumnHeader>{t("postings.memo")}</TableColumnHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {postings.map((posting) => {
            const account = accounts.get(posting.account_id);
            const name =
              systemName(account?.system_role) ??
              account?.name ??
              t("postings.unknownAccount");
            return (
              <TableRow key={posting.id}>
                <TableCell>
                  {name}
                  {posting.statement !== undefined &&
                    ` · ${t("postings.statement", {
                      month: formatReferenceMonth(posting.statement, locale),
                    })}`}
                  {posting.installment !== undefined &&
                    ` · ${t("postings.installment", {
                      number: posting.installment.number,
                      count: posting.installment.count,
                    })}`}
                </TableCell>
                <TableCell numeric>
                  {fmt.money(posting.amount, scale(posting.amount.currency))}
                  {posting.original !== undefined && (
                    <OriginalAmount posting={posting} scale={scale} />
                  )}
                </TableCell>
                <TableCell>
                  <Tag size="sm" tone={statusTone[posting.status ?? "cleared"]}>
                    {t(statusWords[posting.status ?? "cleared"])}
                  </Tag>
                </TableCell>
                <TableCell>
                  {posting.settled_on === undefined
                    ? ""
                    : formatDate(posting.settled_on, locale)}
                </TableCell>
                <TableCell>{posting.memo ?? ""}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </TableContent>
    </Table>
  );
}
