import { Text } from "@slotted/react/typography";

import type { Holding } from "@/features/portfolio/model/portfolio-holdings";
import { useScale } from "@/features/setup";
import { useMoneyFormat } from "@/privacy/use-money-format";
import { directionOf, useAmountTone } from "@/ui/money/amount-tone";

interface HoldingDayCellProps {
  holding: Holding;
  valueIn: string;
}

// The result of the date in the tone of its sign; empty without one.
export function HoldingDayCell({ holding, valueIn }: HoldingDayCellProps) {
  const fmt = useMoneyFormat();
  const scale = useScale();
  const amountTone = useAmountTone();

  if (holding.day === undefined) return null;

  return (
    <Text size="sm" tone={amountTone("result", directionOf(holding.day))}>
      {fmt.signed(
        { amount: holding.day, currency: valueIn },
        scale?.(valueIn) ?? 0,
      )}
    </Text>
  );
}
