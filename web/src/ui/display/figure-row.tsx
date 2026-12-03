import { Skeleton } from "@slotted/react/skeleton";
import { useId } from "react";

import type { FigureCardProps } from "@/ui/display/figure-card";
import { FigureDelta } from "@/ui/display/figure-delta";
import { FigureValue } from "@/ui/display/figure-value";
import styles from "@/ui/display/figure-rows.module.css";

// A figure as a row of the phone panel; the stylesheet chooses the lead among the rows (spec
// 2026-12-01-phone-figures-design, PF2 to PF7).
// Workaround for Slotted issue #274: StatCardGroup's panel form (#247) draws a row's symbol and
// cents at the delta's size, so a row's amount reads in two sizes.
export function FigureRow({
  label,
  value,
  note,
  action,
  delta,
  trend,
  goodWhen = "up",
  attention,
  loading = false,
}: FigureCardProps) {
  const id = useId();

  return (
    <div
      role="group"
      aria-labelledby={id}
      aria-busy={loading || undefined}
      data-attention={loading ? undefined : attention}
      className={styles.figure}
    >
      <span className={styles.label}>
        <span id={id} className={styles.labelText}>
          {label}
        </span>
        {action}
      </span>

      {loading && (
        <span className={styles.value}>
          <Skeleton className={styles.placeholder} />
        </span>
      )}

      {!loading && <FigureValue value={value} />}

      {!loading && delta !== undefined && (
        <FigureDelta delta={delta} goodWhen={goodWhen} />
      )}

      {!loading && trend !== undefined && (
        <span className={styles.trend}>{trend}</span>
      )}

      <span className={styles.note}>
        {loading ? <Skeleton className={styles.placeholder} /> : note}
      </span>
    </div>
  );
}
