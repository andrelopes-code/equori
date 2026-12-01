import { StatCardUnit, StatCardValue } from "@slotted/react/stat-card";

import { useMoneyFormat } from "@/privacy/use-money-format";
import { summaryParts } from "@/ui/money/summary-parts";

export interface MoneyAmount {
  money: { amount: number; currency: string };
  scale: number;
  // A positive amount is written with a leading plus, as useMoneyFormat().signed does.
  signed?: boolean;
}

// An amount as the value of a StatCard: the symbol and the minor digits take the card's unit part
// (smaller, medium weight, muted ink), so the whole units are what the eye reads first.
// StatCardValue's emphasis="whole" formats a number through Intl; an amount here is an integer
// with its scale, written by useMoneyFormat, so its parts are drawn as children.
export function MoneyValue({ money, scale, signed = false }: MoneyAmount) {
  const fmt = useMoneyFormat();
  const parts = summaryParts(
    fmt.summary(money, scale),
    signed && money.amount > 0 && !fmt.hidden,
  );

  return (
    <StatCardValue>
      {parts.map((part, index) =>
        part.unit ? (
          <StatCardUnit key={index}>{part.text}</StatCardUnit>
        ) : (
          part.text
        ),
      )}
    </StatCardValue>
  );
}
