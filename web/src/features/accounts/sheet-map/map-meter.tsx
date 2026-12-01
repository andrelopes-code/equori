import type { CSSProperties } from "react";

import styles from "@/features/accounts/sheet-map/sheet-map.module.css";

export interface MapMeterProps {
  // Each part in percent, with the colour slot it takes; no slot takes the group's colour.
  parts: readonly { key: string; share: number; color?: number | undefined }[];
}

// A short bar under an amount: a parent's split, a card's limit in use, a loan's repaid share
// (spec 2026-12-01-phone-accounts-design, PA4 to PA6). The words beside it say the same.
export function MapMeter({ parts }: MapMeterProps) {
  return (
    <span className={styles.graphic} aria-hidden="true">
      <span className={styles.meter}>
        {parts.map((part) => (
          <span
            key={part.key}
            className={styles.meterPart}
            style={
              {
                "--share": `${String(part.share)}%`,
                ...(part.color === undefined
                  ? {}
                  : { "--ink": `var(--equori-slot-${String(part.color)})` }),
              } as CSSProperties
            }
          />
        ))}
      </span>
    </span>
  );
}
