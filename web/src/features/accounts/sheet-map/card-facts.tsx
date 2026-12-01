import type { components } from "@/api/schema.gen";
import { MapMeter } from "@/features/accounts/sheet-map/map-meter";
import { limitUsage } from "@/features/accounts/sheet-map/sheet-map";
import styles from "@/features/accounts/sheet-map/sheet-map.module.css";
import { kindTitle } from "@/features/accounts/model/account-kinds";
import { numberFormatter } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import type { TFunction } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

type Account = components["schemas"]["Account"];
type Money = components["schemas"]["Money"];

export interface CardFactsProps {
  account: Account;
  scale: (code: string) => number;
}

// A card's share of its limit in use, in words and as a bar; past the limit, by how much, in the
// danger tone the row takes (spec 2026-12-01-phone-accounts-design, PA5).
export function CardFacts({ account, scale }: CardFactsProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const fmt = useMoneyFormat();

  const usage = limitUsage(account);
  const available = account.card?.available_limit;
  const words = cardWords(usage, available, {
    t,
    over: (m) => fmt.money(m, scale(m.currency)),
    percent: (share) =>
      numberFormatter(locale, {
        style: "percent",
        maximumFractionDigits: 0,
      }).format(share / 100),
  });

  return (
    <>
      <span className={styles.detail}>{words}</span>
      {usage !== undefined && (
        <MapMeter parts={[{ key: "used", share: usage }]} />
      )}
    </>
  );
}

function cardWords(
  usage: number | undefined,
  available: Money | undefined,
  {
    t,
    over,
    percent,
  }: {
    t: TFunction;
    over: (m: Money) => string;
    percent: (share: number) => string;
  },
): string {
  if (available !== undefined && available.amount < 0)
    return t("accountCard.meter.credit.over", {
      amount: over({ ...available, amount: -available.amount }),
    });

  if (usage === undefined) return t(kindTitle.credit_card);

  return t("balanceSheet.limitUsed", { percent: percent(usage) });
}
