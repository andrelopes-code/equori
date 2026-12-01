import type { CSSProperties } from "react";

import type { components } from "@/api/schema.gen";
import styles from "@/features/accounts/sheet-map/sheet-map.module.css";
import { numberFormatter } from "@/i18n/format";
import { useAppLocale } from "@/i18n/i18n-provider";
import { MoneyFigure } from "@/ui/money/money-figure";

type Money = components["schemas"]["Money"];

export interface MapHeadProps {
  id: string;
  label: string;
  total: Money;
  scale: number;
  // What the group holds over everything held, from zero to one.
  share: number | undefined;
}

// The head of a group: its name and share, its total, and the share drawn to scale in the group's
// colour (spec 2026-12-01-phone-accounts-design, PA2).
export function MapHead({ id, label, total, scale, share }: MapHeadProps) {
  const [locale] = useAppLocale();

  const percent =
    share === undefined
      ? undefined
      : numberFormatter(locale, {
          style: "percent",
          maximumFractionDigits: 1,
        }).format(share);

  return (
    <h3 className={styles.head} id={id}>
      <span className={styles.headName}>
        {label}
        {percent !== undefined && (
          <span className={styles.headShare}>{percent}</span>
        )}
      </span>
      <span className={styles.headTotal}>
        <MoneyFigure
          amount={total.amount}
          currency={total.currency}
          scale={scale}
        />
      </span>
      {share !== undefined && (
        <span className={styles.scale} aria-hidden="true">
          <span
            className={styles.scaleFill}
            style={{ "--share": `${String(share * 100)}%` } as CSSProperties}
          />
        </span>
      )}
    </h3>
  );
}
