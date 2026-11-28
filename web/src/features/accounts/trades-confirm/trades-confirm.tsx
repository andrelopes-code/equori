import { Button } from "@slotted/react/button";
import { Inline } from "@slotted/react/inline";
import { List } from "@slotted/react/list";
import { Stack } from "@slotted/react/stack";
import { Text } from "@slotted/react/typography";
import { useQueries } from "@tanstack/react-query";

import { useApi } from "@/api/api-context";
import type { components } from "@/api/schema.gen";
import { transactionSummaryQuery } from "@/features/accounts/api";
import { candidateTrades } from "@/features/accounts/trades-confirm/candidate-trade";
import { TradeChoice } from "@/features/accounts/trades-confirm/trade-choice";
import { tradesTotal } from "@/features/accounts/trades-confirm/trades-total";
import { useTradeSelection } from "@/features/accounts/trades-confirm/use-trade-selection";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

type ExternalRecord = components["schemas"]["ExternalRecord"];

interface TradesConfirmProps {
  record: ExternalRecord;
  scale: (code: string) => number;
  busy: boolean;
  onConfirm: (transactionIds: string[]) => void;
}

// A273 NM10: the trades a line may pay, each with a box; confirming is possible only when the
// marked trades sum to the line.
export function TradesConfirm({
  record,
  scale,
  busy,
  onConfirm,
}: TradesConfirmProps) {
  const t = useT();
  const fmt = useMoneyFormat();
  const api = useApi();
  const loaded = useQueries({
    queries: record.candidates.map((id) => transactionSummaryQuery(api, id)),
  });

  const { selected, toggle } = useTradeSelection();

  const trades = candidateTrades(
    loaded.map((q) => q.data),
    record.account_id,
  );
  const { total, difference } = tradesTotal(selected, trades, record.amount);
  const digits = scale(record.amount.currency);
  const ready = selected.length > 0 && difference.amount === 0;

  return (
    <Stack gap={3}>
      <List variant="ruled" aria-label={t("batch.trades.label")}>
        {trades.map((trade) => (
          <TradeChoice
            key={trade.id}
            trade={trade}
            scale={scale}
            checked={selected.includes(trade.id)}
            onToggle={(checked) => {
              toggle(trade.id, checked);
            }}
          />
        ))}
      </List>

      <Inline gap={4}>
        <Text size="sm" numeric="tabular">
          {t("batch.trades.total", {
            total: fmt.signed(total, digits),
            line: fmt.signed(record.amount, digits),
          })}
        </Text>
        {difference.amount !== 0 && (
          <Text size="sm" tone="muted" numeric="tabular">
            {t("batch.trades.difference", {
              difference: fmt.signed(difference, digits),
            })}
          </Text>
        )}
      </Inline>

      <div>
        <Button
          disabled={!ready}
          loading={busy}
          onClick={() => {
            onConfirm([...selected]);
          }}
        >
          {t("batch.trades.confirm")}
        </Button>
      </div>
    </Stack>
  );
}
