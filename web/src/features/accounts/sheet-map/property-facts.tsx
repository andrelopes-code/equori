import type { components } from "@/api/schema.gen";
import { AccountTrend } from "@/features/accounts/balance-sheet/account-trend";
import { usePropertyFigures } from "@/features/accounts/kind-figures/use-property-figures";
import { kindTitle } from "@/features/accounts/model/account-kinds";
import styles from "@/features/accounts/sheet-map/sheet-map.module.css";
import { numberFormatter } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";

type Account = components["schemas"]["Account"];

// Where the change goes inside the caption, so the change alone takes its tone.
const slot = "\u0000";

export interface PropertyFactsProps {
  account: Account;
  note: string | undefined;
  date: string;
  scale: (code: string) => number;
}

// A property's change since its purchase, the change in its tone, and its value over 90 days
// (spec 2026-12-01-phone-accounts-design, PA6).
export function PropertyFacts({
  account,
  note,
  date,
  scale,
}: PropertyFactsProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const { change } = usePropertyFigures(account, false);

  const fraction = change?.fraction;
  const [before = "", after = ""] = t("property.caption", {
    change: slot,
  }).split(slot);
  const percent =
    fraction === undefined
      ? undefined
      : numberFormatter(locale, {
          style: "percent",
          maximumFractionDigits: 1,
          signDisplay: "exceptZero",
        }).format(fraction);

  return (
    <>
      <span className={styles.detail}>
        {note}
        {/* Without a valuation since the purchase the line says what the account is (PA10). */}
        {note === undefined && percent === undefined && t(kindTitle.property)}
        {note === undefined && percent !== undefined && (
          <>
            {before}
            <span
              className={
                fraction !== undefined && fraction < 0
                  ? styles.loss
                  : styles.gain
              }
            >
              {percent}
            </span>
            {after}
          </>
        )}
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
