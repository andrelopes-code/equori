import { Inline } from "@slotted/react/inline";

import { AmountInput } from "@/features/categories/rule-editor/condition-value/amount-input";
import {
  bounds,
  withBound,
} from "@/features/categories/rule-editor/condition-value/condition-bounds";
import { useT } from "@/i18n/i18n-provider";

interface AmountConditionValueProps {
  between: boolean;
  signed: boolean;
  value: unknown;
  currency: string;
  scale: number;
  invalid: boolean;
  onChange: (value: unknown) => void;
}

// An amount, or a range of two amounts for "between"; a signed amount shows its sign.
export function AmountConditionValue({
  between,
  signed,
  value,
  currency,
  scale,
  invalid,
  onChange,
}: AmountConditionValueProps) {
  const t = useT();

  if (!between) {
    return (
      <AmountInput
        label={t("ruleEditor.value")}
        value={value}
        currency={currency}
        scale={scale}
        signed={signed}
        invalid={invalid}
        onChange={onChange}
      />
    );
  }

  const range = bounds(value);
  const [lower, upper] = range;

  return (
    <Inline gap={2} wrap="nowrap">
      <AmountInput
        label={t("ruleEditor.from")}
        value={lower}
        currency={currency}
        scale={scale}
        signed={signed}
        invalid={invalid}
        onChange={(next) => {
          onChange(withBound(range, 0, next));
        }}
      />

      <AmountInput
        label={t("ruleEditor.to")}
        value={upper}
        currency={currency}
        scale={scale}
        signed={signed}
        invalid={invalid}
        onChange={(next) => {
          onChange(withBound(range, 1, next));
        }}
      />
    </Inline>
  );
}
