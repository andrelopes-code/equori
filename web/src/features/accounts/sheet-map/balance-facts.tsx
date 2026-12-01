import type { components } from "@/api/schema.gen";
import { AccountTrend } from "@/features/accounts/balance-sheet/account-trend";
import { shapeOf } from "@/features/accounts/model/account-shape";
import { kindTitle } from "@/features/accounts/model/account-kinds";
import styles from "@/features/accounts/sheet-map/sheet-map.module.css";
import { AccountYield } from "@/features/portfolio";
import { useT } from "@/i18n/i18n-provider";

type Account = components["schemas"]["Account"];

export interface BalanceFactsProps {
  account: Account;
  // The difference that waits, or the balance after the pending settlements.
  note: string | undefined;
  institution: string | undefined;
  date: string;
  scale: (code: string) => number;
}

// An account of money: the one thing to say about it (a note, the yield of money set aside, else
// its institution or kind, so the line is never empty), and its balance over 90 days in the
// group's colour (spec 2026-12-01-phone-accounts-design, PA6, PA10).
export function BalanceFacts({
  account,
  note,
  institution,
  date,
  scale,
}: BalanceFactsProps) {
  const t = useT();

  const kind =
    account.kind === undefined ? undefined : t(kindTitle[account.kind]);
  const set = shapeOf(account.kind) === "circle";

  return (
    <>
      <span className={styles.detail}>
        {note}
        {note === undefined && set && (
          <AccountYield
            accountId={account.id}
            date={date}
            compact
            compactSize="md"
            compactAlign="start"
            fallback={institution ?? kind}
          />
        )}
        {note === undefined && !set && (institution ?? kind)}
      </span>
      <span className={styles.graphic}>
        <AccountTrend
          accountId={account.id}
          name={account.name}
          date={date}
          currency={account.currency}
          scale={scale(account.currency)}
          className={styles.trend}
        />
      </span>
    </>
  );
}
