import { Text } from "@slotted/react/typography";

import type { PendingGroup } from "@/features/accounts/account-record/pending-settlements";
import styles from "@/features/accounts/account-record/pending-settlements.module.css";
import { transactionTitle } from "@/features/transactions";
import { formatDayMonth } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

interface PendingSettlementGroupProps {
  group: PendingGroup;
  currency: string;
  scale: number;
}

// One settlement date: the date and the balance after it, then each transaction that settles on it.
export function PendingSettlementGroup({
  group,
  currency,
  scale,
}: PendingSettlementGroupProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const fmt = useMoneyFormat();

  const money = (amount: number) => fmt.money({ amount, currency }, scale);

  return (
    <div className={styles.group}>
      <div className={styles.head}>
        <Text size="sm" weight="semibold">
          {formatDayMonth(group.date, locale)}
        </Text>
        <Text size="sm" tone="muted" numeric="tabular">
          {t("account.pending.balanceAfter", { amount: money(group.balance) })}
        </Text>
      </div>
      {group.rows.map((row, i) => (
        <div key={`${row.transaction.id}-${String(i)}`} className={styles.row}>
          <Text size="sm" truncate>
            {transactionTitle(row.transaction, t) || t("ledger.untitled")}
          </Text>
          <Text size="sm" numeric="tabular">
            {money(row.amount)}
          </Text>
        </div>
      ))}
    </div>
  );
}
