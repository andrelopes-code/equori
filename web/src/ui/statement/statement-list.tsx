import { List } from "@slotted/react/list";
import type { ReactNode } from "react";

import { cx } from "@/ui/cx";
import styles from "@/ui/statement/statement.module.css";

interface StatementListProps {
  label: string;
  busy?: boolean;
  // Rows without actions keep the actions column, so every amount ends on one line.
  reserveActions?: boolean;
  children: ReactNode;
}

// A phone statement: days of movements on the page ground, rows inside the page margin (spec
// 2026-11-21-mobile-statement).
export function StatementList({
  label,
  busy = false,
  reserveActions = false,
  children,
}: StatementListProps) {
  return (
    <List
      aria-label={label}
      aria-busy={busy}
      variant="plain"
      fill="inset"
      actionsColumn={reserveActions ? "reserve" : "auto"}
      className={cx(
        styles.statement,
        reserveActions ? styles.reserveActions : undefined,
      )}
    >
      {children}
    </List>
  );
}
