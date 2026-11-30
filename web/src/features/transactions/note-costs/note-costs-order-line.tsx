import {
  ListItem,
  ListItemBody,
  ListItemContent,
  ListItemDescription,
  ListItemEnd,
  ListItemLabel,
} from "@slotted/react/list-item";

import { useScale } from "@/features/setup";
import type { NoteCostsOrder } from "@/features/transactions/note-costs/note-costs-groups";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";
import { MoneyFigure } from "@/ui/money/money-figure";

interface NoteCostsOrderLineProps {
  order: NoteCostsOrder;
}

// One order of the note: the investment, its side and quantity, and the gross at the end.
export function NoteCostsOrderLine({ order }: NoteCostsOrderLineProps) {
  const t = useT();
  const fmt = useMoneyFormat();
  const scale = useScale();
  const { quantity, gross } = order;

  return (
    <ListItem>
      <ListItemContent>
        <ListItemBody>
          <ListItemLabel>{order.code}</ListItemLabel>

          <ListItemDescription>
            {t(order.side === "buy" ? "noteCosts.buy" : "noteCosts.sell", {
              quantity: fmt.number(quantity, scale?.(quantity.currency) ?? 0),
            })}
          </ListItemDescription>
        </ListItemBody>

        <ListItemEnd>
          <MoneyFigure
            amount={gross.amount}
            currency={gross.currency}
            scale={scale?.(gross.currency) ?? 0}
          />
        </ListItemEnd>
      </ListItemContent>
    </ListItem>
  );
}
