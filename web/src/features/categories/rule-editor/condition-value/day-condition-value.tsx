import { Inline } from "@slotted/react/inline";

import type { ConditionOperator } from "@/features/categories/rule-editor/rule-draft";
import {
  bounds,
  withBound,
} from "@/features/categories/rule-editor/condition-value/condition-bounds";
import { DayInput } from "@/features/categories/rule-editor/condition-value/day-input";
import { useT } from "@/i18n/i18n-provider";
import { ChoiceSelect } from "@/ui/form-fields/choice-select";

const dayChoices = Array.from({ length: 31 }, (_, index) => {
  const day = String(index + 1);

  return { value: day, label: day };
});

interface DayConditionValueProps {
  operator: ConditionOperator;
  value: unknown;
  invalid: boolean;
  onChange: (value: unknown) => void;
}

// A day of the month, a list of days for "in_list", or a range of two days for "between".
export function DayConditionValue({
  operator,
  value,
  invalid,
  onChange,
}: DayConditionValueProps) {
  const t = useT();

  if (operator === "in_list") {
    return (
      <ChoiceSelect
        label={t("ruleEditor.value")}
        choices={dayChoices}
        multiple
        invalid={invalid}
        value={((value as number[] | null) ?? []).map(String)}
        onChange={(next) => {
          onChange(((next as string[] | null) ?? []).map(Number));
        }}
      />
    );
  }

  if (operator !== "between") {
    return (
      <DayInput
        label={t("ruleEditor.value")}
        value={value}
        invalid={invalid}
        onChange={onChange}
      />
    );
  }

  const range = bounds(value);
  const [lower, upper] = range;

  return (
    <Inline gap={2} wrap="nowrap">
      <DayInput
        label={t("ruleEditor.from")}
        value={lower}
        invalid={invalid}
        onChange={(next) => {
          onChange(withBound(range, 0, next));
        }}
      />

      <DayInput
        label={t("ruleEditor.to")}
        value={upper}
        invalid={invalid}
        onChange={(next) => {
          onChange(withBound(range, 1, next));
        }}
      />
    </Inline>
  );
}
