import { Inline } from "@slotted/react/inline";
import { Text } from "@slotted/react/typography";

import type { Holding } from "@/features/portfolio/model/portfolio-holdings";
import { useScale } from "@/features/setup";
import { formatSignedBasisPoints } from "@/i18n/format";
import { useAppLocale } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";
import { directionOf, useAmountTone } from "@/ui/money/amount-tone";

interface HoldingDayCellProps {
  holding: Holding;
  valueIn: string;
}

// The result of the date in the tone of its sign, and in percent of the value of the day before, as
// the gain cell draws its own; empty without one.
export function HoldingDayCell({ holding, valueIn }: HoldingDayCellProps) {
  const [tag] = useAppLocale();
  const fmt = useMoneyFormat();
  const scale = useScale();
  const amountTone = useAmountTone();

  if (holding.day === undefined) return null;

  return (
    <Inline gap={2} align="center" justify="end" wrap="nowrap">
      <Text size="sm" tone={amountTone("result", directionOf(holding.day))}>
        {fmt.signed(
          { amount: holding.day, currency: valueIn },
          scale?.(valueIn) ?? 0,
        )}
      </Text>
      {holding.dayBp !== undefined && (
        <Text size="sm" tone="muted">
          {formatSignedBasisPoints(holding.dayBp, tag)}
        </Text>
      )}
    </Inline>
  );
}
