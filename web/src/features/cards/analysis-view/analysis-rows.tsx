import type { CSSProperties } from "react";

import type { components } from "@/api/schema.gen";
import { composition } from "@/features/cards/analysis-view/composition";
import styles from "@/features/cards/analysis-view/analysis-rows.module.css";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

type Parts = components["schemas"]["StatementParts"];

const keys = ["purchases", "installments", "charges", "credits"] as const;

export interface AnalysisRowsProps {
  label: string;
  rows: readonly (Parts & {
    key: string;
    name: string;
    leaf?: string | undefined;
  })[];
  scale: number;
}

// build-own-element: the analysis on a phone, where twelve stacked columns in 330 px drew bars
// of a pixel and an axis of long amounts. One row per statement or category: its name and its
// total over a bar of its parts on one scale for every row, the credits struck through the
// bar's end so its solid part is the net (spec 2026-12-01-phone-statements-design, PS10).
export function AnalysisRows({ label, rows, scale }: AnalysisRowsProps) {
  const t = useT();
  const fmt = useMoneyFormat();

  const bars = composition(rows);
  const money = (m: Parts["total"]) => fmt.money(m, scale);
  const spoken = (r: AnalysisRowsProps["rows"][number]) =>
    [
      r.name,
      ...keys.map((key) => `${t(`analysis.${key}`)} ${money(r[key])}`),
    ].join(", ");

  return (
    <ul className={styles.panel} aria-label={label}>
      <li className={styles.legend} aria-hidden="true">
        {keys.map((key) => (
          <span key={key} className={styles.key}>
            <span className={styles.swatch} data-part-key={key} />
            <span className={styles.keyText}>{t(`analysis.${key}`)}</span>
          </span>
        ))}
      </li>

      {rows.map((r, index) => (
        <li key={r.key} className={styles.row}>
          {/* A category's last name: the path before it stays in the table below. */}
          <span className={styles.name}>{r.leaf ?? r.name}</span>
          <span className={styles.total}>{money(r.total)}</span>
          <span className={styles.bar} role="img" aria-label={spoken(r)}>
            {bars[index]?.segments.map((segment) => (
              <span
                key={segment.part}
                className={styles.segment}
                data-part-key={segment.part}
                style={
                  { "--share": `${String(segment.share)}%` } as CSSProperties
                }
              />
            ))}
            {bars[index]?.credit !== undefined && (
              <span
                className={styles.credit}
                style={
                  {
                    "--start": `${String(bars[index].credit.start)}%`,
                    "--share": `${String(bars[index].credit.share)}%`,
                  } as CSSProperties
                }
              />
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
