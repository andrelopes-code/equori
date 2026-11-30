import { Button } from "@slotted/react/button";
import { Text } from "@slotted/react/typography";
import { useState } from "react";

import type { TradeCostsItem } from "@/features/overview/attention/attention";
import { AttentionRow } from "@/features/overview/attention/attention-row";
import { shownCodes } from "@/features/overview/attention/trade-costs-codes";
import { NoteCostsDialog } from "@/features/transactions";
import { formatDate } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";

interface TradeCostsRowProps {
  item: TradeCostsItem;
}

// A note whose costs are not known yet (TC10): the trade date and the button that opens the dialog
// where the costs are set.
export function TradeCostsRow({ item }: TradeCostsRowProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const [open, setOpen] = useState(false);
  const { group } = item;

  return (
    <AttentionRow
      title={t("overview.attention.tradeCosts", {
        codes: shownCodes(group.codes),
      })}
      line={
        <Text size="sm" tone="muted">
          {formatDate(group.date, locale)}
        </Text>
      }
      end={
        <>
          <Button
            size="sm"
            variant="outline"
            tone="secondary"
            onClick={() => {
              setOpen(true);
            }}
          >
            {t("overview.attention.enterCosts")}
          </Button>

          <NoteCostsDialog group={group} open={open} onOpenChange={setOpen} />
        </>
      }
    />
  );
}
