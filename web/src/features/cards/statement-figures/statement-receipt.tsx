import {
  Collapsible,
  CollapsibleHeader,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@slotted/react/collapsible";
import { usePageSizeClass } from "@slotted/react/page";

import type { components } from "@/api/schema.gen";
import { receiptTerms } from "@/features/cards/statement-figures/receipt-terms";
import styles from "@/features/cards/statement-figures/statement-receipt.module.css";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

type Statement = components["schemas"]["StatementDetail"];

export interface StatementReceiptProps {
  statement: Statement;
  scale: (code: string) => number;
}

const words = {
  opening: "statement.receipt.opening",
  charges: "statement.receipt.charges",
  credits: "statement.receipt.credits",
  payments: "statement.receipt.payments",
  total: "statement.receipt.total",
} as const;

// How the total adds up, as a receipt under a disclosure: open on a desk, closed on a phone,
// where the figures above already answer (spec 2026-12-01-phone-statement-detail-design, SD5).
export function StatementReceipt({ statement, scale }: StatementReceiptProps) {
  const t = useT();
  const fmt = useMoneyFormat();
  const compact = usePageSizeClass() === "compact";

  const title = t("statement.receipt.title");

  return (
    <Collapsible defaultOpen={!compact} className={styles.receipt}>
      <CollapsibleHeader>
        <CollapsibleTrigger>{title}</CollapsibleTrigger>
      </CollapsibleHeader>
      <CollapsiblePanel>
        <ul className={styles.rows} aria-label={title}>
          {receiptTerms(statement).map((line) => (
            <li key={line.term} className={styles.row} data-term={line.term}>
              <span className={styles.label}>{t(words[line.term])}</span>
              <span className={styles.amount}>
                {line.sign}
                {fmt.money(line.money, scale(line.money.currency))}
              </span>
            </li>
          ))}
        </ul>
      </CollapsiblePanel>
    </Collapsible>
  );
}
