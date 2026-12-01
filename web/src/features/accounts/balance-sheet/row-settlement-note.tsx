import { Text } from "@slotted/react/typography";

import type { components } from "@/api/schema.gen";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

interface RowSettlementNoteProps {
  after: components["schemas"]["Money"];
  scale: (code: string) => number;
}

// The balance of a row after its pending settlements, under the balance at the institution
// (A275 PS6).
export function RowSettlementNote({ after, scale }: RowSettlementNoteProps) {
  const t = useT();
  const fmt = useMoneyFormat();

  return (
    <Text size="xs" tone="muted" wrap="nowrap">
      {t("account.figure.afterSettlement", {
        amount: fmt.money(after, scale(after.currency)),
      })}
    </Text>
  );
}
