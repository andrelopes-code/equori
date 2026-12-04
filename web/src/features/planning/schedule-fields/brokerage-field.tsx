import { Field, FieldDescription, FieldLabel } from "@slotted/react/field";
import { useQuery } from "@tanstack/react-query";

import { useApi } from "@/api/api-context";
import { accountsQuery } from "@/features/accounts";
import { useT } from "@/i18n/i18n-provider";
import { ChoiceSelect } from "@/ui/form-fields/choice-select";

// The choice that stands for no brokerage; the select holds strings only.
const none = "none";

interface BrokerageFieldProps {
  // The brokerage the saving funds; null without one.
  value: string | null;
  onChange: (brokerageID: string | null) => void;
}

// The brokerage a saving funds, chosen among the open brokerages without a parent account
// (schedule brokerage A278, SB1, SB7).
export function BrokerageField({ value, onChange }: BrokerageFieldProps) {
  const t = useT();
  const api = useApi();
  const accounts = useQuery(accountsQuery(api));
  const brokerages = (accounts.data ?? []).filter(
    (a) =>
      a.kind === "brokerage" &&
      a.parent_id === undefined &&
      a.closed_on === undefined,
  );

  return (
    <Field>
      <FieldLabel>{t("schedule.brokerage")}</FieldLabel>
      <ChoiceSelect
        label={t("schedule.brokerage")}
        multiple={false}
        value={value ?? none}
        choices={[
          { value: none, label: t("schedule.brokerage.none") },
          ...brokerages.map((a) => ({ value: a.id, label: a.name })),
        ]}
        onChange={(next) => {
          if (typeof next === "string") onChange(next === none ? null : next);
        }}
      />
      <FieldDescription>{t("schedule.brokerage.hint")}</FieldDescription>
    </Field>
  );
}
