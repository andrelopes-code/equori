import { EntityPicker } from "@slotted/react/entity-picker";
import { TextField } from "@slotted/react/text-field";

import type { ConditionOperator } from "@/features/categories/rule-editor/rule-draft";
import { useT } from "@/i18n/i18n-provider";

interface TextConditionValueProps {
  operator: ConditionOperator;
  value: unknown;
  invalid: boolean;
  onChange: (value: unknown) => void;
}

// A text, a pattern for "regex", or a list of texts for "in_list" that the reader types in.
export function TextConditionValue({
  operator,
  value,
  invalid,
  onChange,
}: TextConditionValueProps) {
  const t = useT();

  const label = t("ruleEditor.value");

  if (operator === "in_list") {
    const texts = (value as string[] | null) ?? [];

    return (
      <EntityPicker
        aria-label={label}
        selectionMode="multiple"
        overflow="wrap"
        media="none"
        items={texts.map((text) => ({ id: text, label: text, avatar: null }))}
        value={texts}
        invalid={invalid}
        onValueChange={(next) => {
          onChange([...next]);
        }}
        onCreate={(query) => {
          const text = query.trim();

          return text === "" ? null : { id: text, label: text, avatar: null };
        }}
        messages={{ create: t("ruleEditor.addText") }}
      />
    );
  }

  const regex = operator === "regex";

  return (
    <TextField
      aria-label={label}
      value={typeof value === "string" ? value : ""}
      maxLength={200}
      invalid={invalid}
      mono={regex}
      {...(regex ? { placeholder: t("ruleEditor.regexPlaceholder") } : {})}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}
