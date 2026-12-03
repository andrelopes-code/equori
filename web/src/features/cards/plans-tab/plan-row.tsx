import {
  ListItem,
  ListItemBody,
  ListItemButton,
  ListItemEnd,
  ListItemLabel,
  ListItemMeta,
} from "@slotted/react/list-item";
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
export function PlanRow({
  title,
  amount,
  line,
  tone,
  progress,
  onOpen,
}: PlanRowProps) {
  return (
    <ListItem endPlacement="beside" truncate tone={tone}>
      <ListItemButton onClick={onOpen}>
        <ListItemBody>
          <ListItemLabel>{title}</ListItemLabel>
        </ListItemBody>
        <ListItemEnd className={styles.amount}>{amount}</ListItemEnd>
        <ListItemMeta>
          <span className={styles.metaLine}>
            <span className={styles.metaText}>{line}</span>
            {progress !== undefined && (
              <span className={styles.progress} aria-hidden="true">
                <span
                  className={styles.progressFill}
                  style={
                    { "--progress": `${String(progress)}%` } as CSSProperties
                  }
                />
              </span>
            )}
          </span>
        </ListItemMeta>
      </ListItemButton>
    </ListItem>
  );
}
