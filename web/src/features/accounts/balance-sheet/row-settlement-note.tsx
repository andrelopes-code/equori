import { Text } from "@slotted/react/typography";

import { PendingSettlementsPopover } from "@/features/accounts/account-record/pending-settlements-popover";
import type { RowSettlement } from "@/features/accounts/balance-sheet/use-row-settlement";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

interface RowSettlementNoteProps {
  settlement: RowSettlement;
  scale: (code: string) => number;
  // A table row opens the pending settlements from the note; a phone row is a link as a whole,
  // so its note is text.
  interactive: boolean;
}

// The balance of a row after its pending settlements, under the balance at the institution
// (A275 PS6). The note is the trigger of the list, so the row keeps its lines and its width.
export function RowSettlementNote({
  settlement,
  scale,
  interactive,
}: RowSettlementNoteProps) {
  const t = useT();
  const fmt = useMoneyFormat();

  const { after } = settlement;
  const note = t("account.figure.afterSettlement", {
    amount: fmt.money(after, scale(after.currency)),
  });

  return (
    <Text size="xs" tone="muted" wrap="nowrap">
      {interactive ? (
        <PendingSettlementsPopover
          groups={settlement.groups}
          currency={after.currency}
          scale={scale(after.currency)}
          more={settlement.more}
          note={note}
        />
      ) : (
        note
      )}
    </Text>
  );
}
