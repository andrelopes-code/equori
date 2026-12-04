import { Switch } from "@slotted/react/switch";

import { AmountConditionValue } from "@/features/categories/rule-editor/condition-value/amount-condition-value";
import { ChoiceConditionValue } from "@/features/categories/rule-editor/condition-value/choice-condition-value";
import { DayConditionValue } from "@/features/categories/rule-editor/condition-value/day-condition-value";
import { EntityConditionValue } from "@/features/categories/rule-editor/condition-value/entity-condition-value";
import type { RuleCondition } from "@/features/categories/rule-editor/rule-draft";
import { TextConditionValue } from "@/features/categories/rule-editor/condition-value/text-condition-value";
import { useT } from "@/i18n/i18n-provider";
import type { Choice } from "@/ui/form-fields/choice-select";

interface ConditionValueProps {
  condition: RuleCondition;
  onChange: (value: unknown) => void;
  payees: readonly Choice[];
  accounts: readonly Choice[];
  currency: string;
  scale: number;
  invalid: boolean;
}

// The value control of one condition, typed by its field and operator (A21).
export function ConditionValue({
  condition,
  onChange,
  payees,
  accounts,
  currency,
  scale,
  invalid,
}: ConditionValueProps) {
  const t = useT();

  const { field, operator, value } = condition;
  const list = operator === "in_list";

  switch (field) {
    case "description":
    case "raw_description":
      return (
        <TextConditionValue
          operator={operator}
          value={value}
          invalid={invalid}
          onChange={onChange}
        />
      );

    case "payee":
    case "account":
      return (
        <EntityConditionValue
          choices={field === "payee" ? payees : accounts}
          list={list}
          value={value}
          invalid={invalid}
          onChange={onChange}
        />
      );

    case "account_kind":
    case "source":
    case "weekday":
      return (
        <ChoiceConditionValue
          field={field}
          list={list}
          value={value}
          invalid={invalid}
          onChange={onChange}
        />
      );

    case "amount":
    case "absolute_amount":
      return (
        <AmountConditionValue
          between={operator === "between"}
          signed={field === "amount"}
          value={value}
          currency={currency}
          scale={scale}
          invalid={invalid}
          onChange={onChange}
        />
      );

    case "day_of_month":
      return (
        <DayConditionValue
          operator={operator}
          value={value}
          invalid={invalid}
          onChange={onChange}
        />
      );

    case "installment":
      return (
        <Switch
          checked={value === true}
          onCheckedChange={(checked) => {
            onChange(checked);
          }}
        >
          {value === true
            ? t("rule.installment.yes")
            : t("rule.installment.no")}
        </Switch>
      );
  }
}
