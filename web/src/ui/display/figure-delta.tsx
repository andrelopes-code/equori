import { Glyph, Icon } from "@slotted/react/icon";
import { toneOf, trendOf } from "@slotted/react/stat-card";
import { VisuallyHidden } from "@slotted/react/visually-hidden";

import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { numberFormatter } from "@/i18n/format";
import type { MessageKey } from "@/i18n/catalog.en";
import styles from "@/ui/display/figure-rows.module.css";

export interface FigureDeltaProps {
  // A fraction: 0.008 reads "+0.8%".
  delta: number;
  goodWhen: "up" | "down" | "none";
}

const trendWords = {
  up: "figure.trend.up",
  down: "figure.trend.down",
  flat: "figure.trend.flat",
} as const satisfies Record<ReturnType<typeof trendOf>, MessageKey>;

// The change of a figure row as StatCardDelta draws it: the trend glyph, turned over for a fall,
// and the share with its sign, in the tone of its direction (PF6).
// Workaround for Slotted issue #265: StatDelta (#248) is drawn by the panel's rows, which stay
// the app's own until a lead without a delta keeps its layout.
export function FigureDelta({ delta, goodWhen }: FigureDeltaProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const trend = trendOf(delta);
  // The direction is heard before the share, as StatCardDelta says it.
  const heard = `${t(trendWords[trend])} `;
  const share = numberFormatter(locale, {
    style: "percent",
    signDisplay: "exceptZero",
    maximumFractionDigits: 1,
  }).format(delta);

  return (
    <span
      className={styles.delta}
      data-trend={trend}
      data-tone={toneOf(trend, goodWhen)}
    >
      <span className={styles.indicator} aria-hidden="true">
        <Icon size="text" directional={trend !== "flat"}>
          <Glyph name={trend === "flat" ? "minus" : "trending-up"} />
        </Icon>
      </span>
      <VisuallyHidden>{heard}</VisuallyHidden>
      {share}
    </span>
  );
}
