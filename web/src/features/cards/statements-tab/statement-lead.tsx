import { Link } from "@slotted/react/link";
import type { LinkOptions } from "@tanstack/react-router";
import type { CSSProperties } from "react";

import type { Statement } from "@/features/cards/model/statement-groups";
import type { StatementLine } from "@/features/cards/statements-tab/statement-line";
import styles from "@/features/cards/statements-tab/statements-phone.module.css";
import { useMoneyFormat } from "@/privacy/use-money-format";
import { summaryParts } from "@/ui/money/summary-parts";
import { routeTo } from "@/ui/navigation/route-to";

export interface StatementLeadProps {
  title: string;
  money: Statement["unpaid"];
  scale: number;
  line: StatementLine | undefined;
  // How far the open cycle has run, in percent (PS3).
  cycle: number | undefined;
  to: LinkOptions;
}

// The statement that asks for action, or the open one, at the figure size (spec
// 2026-12-01-phone-statements-design, PS2, PS3).
export function StatementLead({
  title,
  money,
  scale,
  line,
  cycle,
  to,
}: StatementLeadProps) {
  const fmt = useMoneyFormat();
  const parts = summaryParts(fmt.summary(money, scale), false);

  return (
    <Link
      variant="neutral"
      underline="none"
      className={styles.lead}
      data-tone={line?.tone}
      render={routeTo(to)}
    >
      <span className={styles.leadLabel}>{title}</span>
      <span className={styles.leadValue}>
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
      {line !== undefined && <span className={styles.meta}>{line.text}</span>}
      {cycle !== undefined && (
        <span className={styles.cycle} aria-hidden="true">
          <span
            className={styles.cycleFill}
            style={{ "--cycle": `${String(cycle)}%` } as CSSProperties}
          />
        </span>
      )}
    </Link>
  );
}
