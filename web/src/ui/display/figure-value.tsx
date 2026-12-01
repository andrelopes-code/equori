import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";
import styles from "@/ui/display/figure-rows.module.css";
import type { MoneyAmount } from "@/ui/money/money-value";
import { summaryParts } from "@/ui/money/summary-parts";

export interface FigureValueProps {
  value: string | MoneyAmount | undefined;
}

// The value of a figure row: text as written, an amount with its symbol and cents apart, or a dash
// when there is none (PF4, PF7).
export function FigureValue({ value }: FigureValueProps) {
  const t = useT();
  const fmt = useMoneyFormat();

  if (value === undefined)
    return (
      <span className={styles.value} data-empty="">
        {t("figure.empty")}
      </span>
    );

  if (typeof value === "string")
    return <span className={styles.value}>{value}</span>;

  const { money, scale, signed = false } = value;
  const parts = summaryParts(
    fmt.summary(money, scale),
    signed && money.amount > 0 && !fmt.hidden,
  );

  return (
    <span className={styles.value}>
      {parts.map((part, index) =>
        part.unit ? (
          <span key={index} className={styles.unit}>
            {part.text}
          </span>
        ) : (
          part.text
        ),
      )}
    </span>
  );
}
