import { Link } from "@slotted/react/link";
import type { LinkOptions } from "@tanstack/react-router";
import type { CSSProperties } from "react";

import type { StatementLine } from "@/features/cards/statements-tab/statement-line";
import styles from "@/features/cards/statements-tab/statements-phone.module.css";
import { routeTo } from "@/ui/navigation/route-to";

export interface StatementRowProps {
  title: string;
  amount: string;
  line: StatementLine | undefined;
  // The amount against the largest of the history, in percent; only a past statement has one.
  share?: number | undefined;
  to: LinkOptions;
}

// One statement on a phone: the month and the amount, and one line only when there is something
// to say (spec 2026-12-01-phone-statements-design, PS4, PS6).
// The row is the app's own, as the lead statement and the upcoming fold that share its panel: the
// share bar stands in a column of its own between the month and the amount.
export function StatementRow({
  title,
  amount,
  line,
  share,
  to,
}: StatementRowProps) {
  return (
    <Link
      variant="neutral"
      underline="none"
      className={styles.row}
      data-tone={line?.tone}
      render={routeTo(to)}
    >
      <span className={styles.title}>{title}</span>
      {share !== undefined && (
        <span className={styles.share} aria-hidden="true">
          <span
            className={styles.shareFill}
            style={{ "--share": `${String(share)}%` } as CSSProperties}
          />
        </span>
      )}
      <span className={styles.amount}>{amount}</span>
      {line !== undefined && <span className={styles.meta}>{line.text}</span>}
    </Link>
  );
}
