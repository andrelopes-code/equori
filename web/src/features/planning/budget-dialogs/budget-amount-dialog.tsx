import { Button } from "@slotted/react/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@slotted/react/dialog";
import { Field, FieldError, FieldLabel } from "@slotted/react/field";
import { useState } from "react";

import { errorText } from "@/api/problem";
import type { components } from "@/api/schema.gen";
import { useAddBudgetAmount } from "@/features/planning/api";
import {
  coveredUntil,
  plannedIn,
} from "@/features/planning/model/budget-month";
import { useScale } from "@/features/setup";
import { formatMonthSlashYear } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { FormNotice } from "@/ui/form-layout/form-notice";
import { FormLayout } from "@/ui/form-layout/form-layout";
import { FormRow } from "@/ui/form-layout/form-row";
import { MoneyInput } from "@/ui/money/money-input";
import { MonthControl } from "@/ui/navigation/month-control";
import { useOverlayOpen } from "@/ui/dialogs/use-overlay-open";
import { useStableCallback } from "@/ui/runtime/use-stable-callback";

type Budget = components["schemas"]["Budget"];

interface BudgetAmountDialogProps {
  budget: Budget;
  // The month on screen, YYYY-MM: the one the dialog opens on.
  month: string;
  onDone: () => void;
  onCancel: () => void;
}

// The amount of a budget from any month on, up to its next version (budget corrections BC4).
export function BudgetAmountDialog({
  budget,
  month,
  onDone,
  onCancel,
}: BudgetAmountDialogProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const scale = useScale();
  const overlayOpen = useOverlayOpen();
  const add = useAddBudgetAmount();
  const [from, setFrom] = useState(month);
  // Until the reader types, the field shows the amount in force in the chosen month.
  const [typed, setTyped] = useState<number>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<string | null>(null);
  const amount = typed ?? plannedIn(budget, from);
  const currency = budget.amounts[0]?.amount.currency;
  const until = coveredUntil(budget, from);
  const openChange = useStableCallback((open: boolean) => {
    if (!open) onCancel();
  });
  return (
    <Dialog open={overlayOpen} size="md" onOpenChange={openChange}>
      <DialogContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const next: Record<string, string> = {};
            if (amount <= 0) next.amount = t("budget.required.amount");
            setErrors(next);
            setSummary(null);
            if (Object.keys(next).length > 0 || currency === undefined) return;
            add
              .mutateAsync({
                id: budget.id,
                amount: {
                  effective_from: from,
                  amount: { amount, currency },
                },
              })
              .then(onDone)
              .catch((caught: unknown) => {
                setSummary(errorText(caught, t));
              });
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("budget.changeAmount")}</DialogTitle>
            <DialogDescription>
              {t(appliesKey(from, until), {
                month: formatMonthSlashYear(from, locale),
                until: formatMonthSlashYear(until ?? from, locale),
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FormLayout>
              {summary !== null && <FormNotice>{summary}</FormNotice>}
              <FormRow>
                <Field required>
                  <FieldLabel>{t("budget.from")}</FieldLabel>
                  <MonthControl
                    label={t("budget.from")}
                    value={from}
                    onChange={setFrom}
                  />
                </Field>

                <Field invalid={errors.amount !== undefined} required>
                  <FieldLabel>{t("budget.amount")}</FieldLabel>
                  {currency !== undefined && scale !== null && (
                    <MoneyInput
                      size="field"
                      value={amount}
                      onChange={setTyped}
                      currency={currency}
                      scale={scale(currency)}
                      sign="neutral"
                    />
                  )}
                  {errors.amount !== undefined && (
                    <FieldError>{errors.amount}</FieldError>
                  )}
                </Field>
              </FormRow>
            </FormLayout>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" tone="secondary" onClick={onCancel}>
              {t("detail.cancel")}
            </Button>
            <Button type="submit" loading={add.isPending}>
              {t("budget.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// The sentence that says which months an amount set in from covers.
function appliesKey(from: string, until: string | undefined) {
  if (until === undefined) return "budget.appliesFrom";

  return until === from ? "budget.appliesOnly" : "budget.appliesUntil";
}
