import { PageHeaderNotice } from "@slotted/react/page-header";

import type { components } from "@/api/schema.gen";
import { statementStatusWords } from "@/features/cards/model/statement-words";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

type Statement = components["schemas"]["StatementDetail"];

export interface StatementNoticeProps {
  statement: Statement;
  scale: (code: string) => number;
  onPay: () => void;
}

const owing = new Set<Statement["status"]>([
  "overdue",
  "closed",
  "partially_paid",
]);

// What a statement that owes asks on a phone: its state and what is left to pay, which opens the
// payment; the terms stay in the subheading (spec 2026-12-03-phone-page-header-design, PH4).
export function StatementNotice({
  statement: s,
  scale,
  onPay,
}: StatementNoticeProps) {
  const t = useT();
  const fmt = useMoneyFormat();

  if (!owing.has(s.status) || s.unpaid.amount <= 0) return null;

  return (
    <PageHeaderNotice
      tone={s.status === "overdue" ? "danger" : "warning"}
      value={fmt.money(s.unpaid, scale(s.unpaid.currency))}
      onClick={onPay}
    >
      {t(statementStatusWords[s.status])}
    </PageHeaderNotice>
  );
}
