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
import { Field, FieldDescription, FieldLabel } from "@slotted/react/field";
import { TextFieldAction } from "@slotted/react/text-field";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "@/api/api-context";
import { errorText } from "@/api/problem";
import type { components } from "@/api/schema.gen";
import { accountsQuery } from "@/features/accounts";
import { usePayStatement } from "@/features/cards/api";
import { statementUnpaid } from "@/features/cards/model/statement-amount";
import { AccountField } from "@/features/transactions";
import { formatMonthTitle } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useToday } from "@/i18n/today";
import { DateInput } from "@/ui/form-fields/date-input";
import { FormNotice } from "@/ui/form-layout/form-notice";
import { FormLayout } from "@/ui/form-layout/form-layout";
import { MoneyInput } from "@/ui/money/money-input";
import { useStableCallback } from "@/ui/runtime/use-stable-callback";
import { useOverlayOpen } from "@/ui/dialogs/use-overlay-open";
import { useMoneyFormat } from "@/privacy/use-money-format";

type Statement = components["schemas"]["StatementSummary"];

// M08: a statement paid from a balance account; the lines under the form say what the statement
// and the account become before the confirm (FM-14).
export function PayDialog({
  statement,
  scale,
  onDone,
  onCancel,
}: {
  statement: Statement;
  scale: (code: string) => number;
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const overlayOpen = useOverlayOpen();
  const [locale] = useAppLocale();
  const fmt = useMoneyFormat();
  const today = useToday();
  const accounts = useQuery(accountsQuery(useApi()));
  const pay = usePayStatement();
  // A138: an open statement owes its own cycle, not the previous one not yet due.
  const unpaid = statementUnpaid(statement);
  const currency = unpaid.currency;
  const [date, setDate] = useState(today);
  const [from, setFrom] = useState<string | null>(null);
  const [amount, setAmount] = useState(unpaid.amount);
  const [error, setError] = useState<string | null>(null);
  const change = useStableCallback((open: boolean) => {
    if (!open) onCancel();
  });
  const money = (value: number) =>
    fmt.money({ amount: value, currency }, scale(currency));
  const minimum = statement.institution?.minimum;
  const presets = [
    {
      key: "unpaid",
      label: t("pay.preset.unpaid"),
      value: unpaid.amount,
    },
    ...(minimum === undefined
      ? []
      : [
          {
            key: "minimum",
            label: t("pay.preset.minimum"),
            value: minimum.amount,
          },
        ]),
  ];
  const left = unpaid.amount - amount;
  return (
    <Dialog open={overlayOpen} size="md" onOpenChange={change}>
      <DialogContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (from === null || amount === 0) return;
            setError(null);
            pay
              .mutateAsync({
                id: statement.id,
                body: {
                  date,
                  from_account_id: from,
                  amount: { amount, currency },
                },
              })
              .then(onDone)
              .catch((caught: unknown) => {
                setError(errorText(caught, t));
              });
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {t("pay.title", {
                month: formatMonthTitle(statement.reference, locale),
              })}
            </DialogTitle>
            <DialogDescription>{t("pay.hint")}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FormLayout>
              {error !== null && <FormNotice>{error}</FormNotice>}

              <Field required>
                <FieldLabel>{t("pay.amount")}</FieldLabel>
                <MoneyInput
                  size="field"
                  value={amount}
                  onChange={setAmount}
                  currency={currency}
                  scale={scale(currency)}
                  sign="neutral"
                  end={presets.map((preset) => (
                    <TextFieldAction
                      key={preset.key}
                      aria-pressed={amount === preset.value}
                      onClick={() => {
                        setAmount(preset.value);
                      }}
                    >
                      {preset.label}
                    </TextFieldAction>
                  ))}
                />
                {amount > 0 && left > 0 && (
                  <FieldDescription live="polite">
                    {t("pay.leaves", { amount: money(left) })}
                  </FieldDescription>
                )}
              </Field>

              {accounts.data !== undefined && (
                <Field required>
                  <FieldLabel>{t("pay.from")}</FieldLabel>
                  <AccountField
                    accounts={accounts.data}
                    value={from}
                    onChange={setFrom}
                    exclude={statement.account_id}
                    name="from_account_id"
                    title={t("pay.from")}
                    amount={amount}
                    direction="out"
                    date={date}
                    categoryId={null}
                    payeeId={null}
                    kind="transfer"
                    currency={currency}
                    scale={scale}
                  />
                </Field>
              )}

              <Field required>
                <FieldLabel>{t("pay.date")}</FieldLabel>
                <DateInput name="date" value={date} onChange={setDate} />
              </Field>
            </FormLayout>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" tone="secondary" onClick={onCancel}>
              {t("detail.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={from === null || amount === 0}
              loading={pay.isPending}
            >
              {t("pay.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
