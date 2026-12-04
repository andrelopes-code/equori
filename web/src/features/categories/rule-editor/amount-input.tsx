import { CurrencyField } from "@slotted/react/currency-field";

import type { components } from "@/api/schema.gen";

type Money = components["schemas"]["Money"];

interface AmountInputProps {
  label: string;
  value: unknown;
  currency: string;
  scale: number;
  signed: boolean;
  invalid: boolean;
  onChange: (value: Money | null) => void;
}

export function AmountInput({
  label,
  value,
  currency,
  scale,
  signed,
  invalid,
  onChange,
}: AmountInputProps) {
  const amount = isMoney(value) ? value.amount : null;

  return (
    <CurrencyField
      aria-label={label}
      currency={currency}
      unit="minor"
      fractionDigits={scale}
      value={amount}
      invalid={invalid}
      format={{ signDisplay: signed ? "always" : "auto" }}
      onValueChange={(next: number | null) => {
        onChange(next === null ? null : { amount: next, currency });
      }}
    />
  );
}

function isMoney(value: unknown): value is Money {
  return typeof value === "object" && value !== null && "amount" in value;
}
