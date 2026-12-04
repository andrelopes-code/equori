import type { ConditionField } from "@/features/categories/rule-editor/rule-draft";
import type { MessageKey } from "@/i18n/catalog.en";
import { useT } from "@/i18n/i18n-provider";
import { ChoiceSelect } from "@/ui/form-fields/choice-select";

const accountKinds = [
  "checking",
  "savings",
  "cash",
  "wallet",
  "benefit",
  "reserve",
  "brokerage",
  "receivable",
  "property",
  "credit_card",
  "loan",
  "payable",
];
const origins = ["manual", "import", "schedule"];
const weekdays = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

// The closed set of values each field offers, and the catalog prefix of their labels.
const choiceSets = {
  account_kind: { values: accountKinds, prefix: "kind" },
  source: { values: origins, prefix: "origin" },
  weekday: { values: weekdays, prefix: "weekday" },
};

type ChoiceField = Extract<ConditionField, keyof typeof choiceSets>;

interface ChoiceConditionValueProps {
  field: ChoiceField;
  list: boolean;
  value: unknown;
  invalid: boolean;
  onChange: (value: unknown) => void;
}

// One value of a closed set (an account kind, an origin, a weekday), or several for "in_list".
export function ChoiceConditionValue({
  field,
  list,
  value,
  invalid,
  onChange,
}: ChoiceConditionValueProps) {
  const t = useT();

  const { values, prefix } = choiceSets[field];
  const choices = values.map((choice) => ({
    value: choice,
    label: t(`${prefix}.${choice}` as MessageKey),
  }));

  return (
    <ChoiceSelect
      label={t("ruleEditor.value")}
      choices={choices}
      multiple={list}
      invalid={invalid}
      value={value as string | string[] | null}
      onChange={(next) => {
        onChange(next ?? (list ? [] : null));
      }}
    />
  );
}
