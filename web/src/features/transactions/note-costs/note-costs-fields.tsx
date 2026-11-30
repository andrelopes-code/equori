import { Field, FieldError, FieldLabel } from "@slotted/react/field";

import type { NoteCostsGroup } from "@/features/transactions/note-costs/note-costs-groups";
import type { NoteCosts } from "@/features/transactions/note-costs/use-note-costs";
import { useT } from "@/i18n/i18n-provider";
import { MoneyInput } from "@/ui/money/money-input";

interface NoteCostsFieldsProps {
  group: NoteCostsGroup;
  costs: NoteCosts;
  // Decimal places of the cash currency of the group.
  scale: number;
}

// The fees of the note and, when it holds a sale, the income tax withheld on it (TC11).
export function NoteCostsFields({ group, costs, scale }: NoteCostsFieldsProps) {
  const t = useT();
  const { errors } = costs;

  return (
    <>
      <Field required invalid={errors.fees !== undefined}>
        <FieldLabel>{t("noteCosts.fees")}</FieldLabel>
        <MoneyInput
          size="field"
          value={costs.fees}
          currency={group.currency}
          scale={scale}
          sign="neutral"
          invalid={errors.fees !== undefined}
          onChange={costs.setFees}
        />
        {errors.fees !== undefined && <FieldError>{errors.fees}</FieldError>}
      </Field>

      {group.sale && (
        <Field invalid={errors.taxes !== undefined}>
          <FieldLabel>{t("noteCosts.taxes")}</FieldLabel>
          <MoneyInput
            size="field"
            value={costs.taxes}
            currency={group.currency}
            scale={scale}
            sign="neutral"
            invalid={errors.taxes !== undefined}
            onChange={costs.setTaxes}
          />
          {errors.taxes !== undefined && (
            <FieldError>{errors.taxes}</FieldError>
          )}
        </Field>
      )}
    </>
  );
}
