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
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@slotted/react/field";
import { useState } from "react";

import { ProblemError, errorText, fieldErrors } from "@/api/problem";
import type { components } from "@/api/schema.gen";
import { useCreateAssertion } from "@/features/accounts/api";
import { AssertionDifference } from "@/features/accounts/reconciliation/assertion-difference";
import { useT } from "@/i18n/i18n-provider";
import { useToday } from "@/i18n/today";
import { DateInput } from "@/ui/form-fields/date-input";
import { FormLayout } from "@/ui/form-layout/form-layout";
import { FormRow } from "@/ui/form-layout/form-row";
import { MoneyInput } from "@/ui/money/money-input";
import { useOverlayOpen } from "@/ui/dialogs/use-overlay-open";
import { useStableCallback } from "@/ui/runtime/use-stable-callback";

type Account = components["schemas"]["Account"];
type AssertionResult = components["schemas"]["AssertionResult"];

// The institution's balance on a day, recorded in a dialog: a form opened in place inside the
// section went unnoticed (owner review item 13). A liability's balance is what is owed, typed as
// a positive amount and sent negative.
export function AssertionDialog({
  account,
  scale,
  onDone,
  onCancel,
}: {
  account: Account;
  scale: number;
  onDone: (result: AssertionResult) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const overlayOpen = useOverlayOpen();
  const today = useToday();
  const create = useCreateAssertion();
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<string | null>(null);
  const owed = account.class === "liability";
  const amountError = errors.amount ?? summary ?? undefined;
  const change = useStableCallback((open: boolean) => {
    if (!open) onCancel();
  });
  return (
    <Dialog open={overlayOpen} size="sm" onOpenChange={change}>
      <DialogContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setErrors({});
            setSummary(null);
            create
              .mutateAsync({
                id: account.id,
                date,
                amount: {
                  amount: owed ? -amount : amount,
                  currency: account.currency,
                },
              })
              .then(onDone)
              .catch((caught: unknown) => {
                if (caught instanceof ProblemError)
                  setErrors(fieldErrors(caught.problem));
                setSummary(errorText(caught, t));
              });
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("reconciliation.formTitle")}</DialogTitle>
            <DialogDescription>
              {t("reconciliation.formHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FormLayout>
              <FormRow>
                <Field required invalid={errors.date !== undefined}>
                  <FieldLabel>{t("reconciliation.date")}</FieldLabel>
                  <DateInput
                    name="date"
                    value={date}
                    onChange={setDate}
                    max={today}
                  />
                  {errors.date !== undefined && (
                    <FieldError>{errors.date}</FieldError>
                  )}
                </Field>

                <Field
                  required
                  invalid={errors.amount !== undefined || summary !== null}
                >
                  <FieldLabel>
                    {t(
                      owed
                        ? "reconciliation.amountOwed"
                        : "reconciliation.amount",
                    )}
                  </FieldLabel>
                  <MoneyInput
                    size="field"
                    value={amount}
                    onChange={setAmount}
                    currency={account.currency}
                    scale={scale}
                    sign="neutral"
                  />
                  <FieldDescription>
                    {t("reconciliation.amountHint")}
                  </FieldDescription>
                  {amountError !== undefined && (
                    <FieldError>{amountError}</FieldError>
                  )}
                </Field>
              </FormRow>
              <AssertionDifference
                account={account}
                date={date}
                asserted={owed ? -amount : amount}
                scale={scale}
              />
            </FormLayout>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" tone="secondary" onClick={onCancel}>
              {t("detail.cancel")}
            </Button>
            <Button type="submit" loading={create.isPending}>
              {t("reconciliation.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
