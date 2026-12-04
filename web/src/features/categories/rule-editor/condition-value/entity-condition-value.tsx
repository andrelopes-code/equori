import { EntityPicker } from "@slotted/react/entity-picker";

import { useT } from "@/i18n/i18n-provider";
import type { Choice } from "@/ui/form-fields/choice-select";

interface EntityConditionValueProps {
  choices: readonly Choice[];
  list: boolean;
  value: unknown;
  invalid: boolean;
  onChange: (value: unknown) => void;
}

// A payee or an account of the book, or a list of them for "in_list".
export function EntityConditionValue({
  choices,
  list,
  value,
  invalid,
  onChange,
}: EntityConditionValueProps) {
  const t = useT();

  const label = t("ruleEditor.value");
  const items = choices.map((choice) => ({
    id: choice.value,
    label: choice.label,
    avatar: null,
  }));

  if (list) {
    return (
      <EntityPicker
        aria-label={label}
        selectionMode="multiple"
        overflow="wrap"
        media="none"
        openOn="focus"
        items={items}
        value={(value as string[] | null) ?? []}
        invalid={invalid}
        onValueChange={(next) => {
          onChange([...next]);
        }}
      />
    );
  }

  return (
    <EntityPicker
      aria-label={label}
      media="none"
      openOn="focus"
      items={items}
      value={typeof value === "string" ? value : null}
      invalid={invalid}
      onValueChange={(next) => {
        onChange(next);
      }}
    />
  );
}
