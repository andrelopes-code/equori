import { Checkbox } from "@slotted/react/checkbox";
import {
  ListItem,
  ListItemBody,
  ListItemContent,
  ListItemDescription,
  ListItemEnd,
  ListItemLabel,
  ListItemStart,
} from "@slotted/react/list-item";
import { Text } from "@slotted/react/typography";

import type { CandidateTrade } from "@/features/accounts/trades-confirm/candidate-trade";
import { formatDate } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

interface TradeChoiceProps {
  trade: CandidateTrade;
  scale: (code: string) => number;
  checked: boolean;
  onToggle: (checked: boolean) => void;
}

// One trade the line may pay: a box, its name and date, its cash on the line's account.
export function TradeChoice({
  trade,
  scale,
  checked,
  onToggle,
}: TradeChoiceProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const fmt = useMoneyFormat();

  const name =
    trade.description === "" ? t("ledger.untitled") : trade.description;

  return (
    <ListItem selected={checked} truncate>
      <ListItemContent>
        <ListItemStart>
          <Checkbox
            aria-label={name}
            checked={checked}
            onCheckedChange={onToggle}
          />
        </ListItemStart>
        <ListItemBody>
          <ListItemLabel>{name}</ListItemLabel>
          <ListItemDescription>
            {formatDate(trade.date, locale)}
          </ListItemDescription>
        </ListItemBody>
        <ListItemEnd>
          <Text numeric="tabular" size="sm" weight="semibold">
            {fmt.signed(trade.amount, scale(trade.amount.currency))}
          </Text>
        </ListItemEnd>
      </ListItemContent>
    </ListItem>
  );
}
