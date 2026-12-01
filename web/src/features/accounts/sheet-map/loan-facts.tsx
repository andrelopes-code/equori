import type { components } from "@/api/schema.gen";
import { useLoanFigures } from "@/features/accounts/kind-figures/use-loan-figures";
import { MapMeter } from "@/features/accounts/sheet-map/map-meter";
import styles from "@/features/accounts/sheet-map/sheet-map.module.css";
import { numberFormatter } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";

type Account = components["schemas"]["Account"];

export interface LoanFactsProps {
  account: Account;
}

// A loan's repaid share, in words and as a bar (spec 2026-12-01-phone-accounts-design, PA6).
export function LoanFacts({ account }: LoanFactsProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const { figures } = useLoanFigures(account);

  const fraction = figures?.fraction;

  if (fraction === undefined) return null;

  const percent = numberFormatter(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(fraction);

  return (
    <>
      <span className={styles.detail}>{t("loan.lineNoEnd", { percent })}</span>
      <MapMeter parts={[{ key: "repaid", share: fraction * 100 }]} />
    </>
  );
}
