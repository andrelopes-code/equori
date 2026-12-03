import type { CSSProperties } from "react";

import styles from "@/features/cards/plans-tab/plans-phone.module.css";

export interface PlanRowProps {
  title: string;
  amount: string | undefined;
  line: string;
  tone: "success" | undefined;
  // Installments billed against the count, in percent; only a running plan has one.
  progress?: number | undefined;
  onOpen: () => void;
}

// One plan on a phone: the purchase and its installment, then where it stands; the row opens the
// plan's drawer (spec 2026-12-01-phone-plans-design, PP3, PP4).
// Workaround for Slotted issue #266: a ListItem with a meta line (#251) taller than its two lines
// stretches both rows, so the plan's name and its line stand apart instead of centred together.
export function PlanRow({
  title,
  amount,
  line,
  tone,
  progress,
  onOpen,
}: PlanRowProps) {
  return (
    <button
      type="button"
      className={styles.row}
      data-tone={tone}
      onClick={onOpen}
    >
      <span className={styles.title}>{title}</span>
      <span className={styles.amount}>{amount}</span>
      <span className={styles.meta}>{line}</span>
      {progress !== undefined && (
        <span className={styles.progress} aria-hidden="true">
          <span
            className={styles.progressFill}
            style={{ "--progress": `${String(progress)}%` } as CSSProperties}
          />
        </span>
      )}
    </button>
  );
}
