import { useState } from "react";

import { ProblemError, errorText, fieldErrors } from "@/api/problem";
import type { components } from "@/api/schema.gen";
import { useCorrectTrade, useRecordTrade } from "@/features/transactions/api";
import type { TradeDraft } from "@/features/transactions/trade-entry/trade-draft";
import { tradeOrder } from "@/features/transactions/trade-entry/trade-order";
import type { TradeCorrection } from "@/features/transactions/trade-entry/use-trade-entry/use-trade-entry";
import { tradeProblems } from "@/features/transactions/trade-entry/use-trade-entry/trade-problems";
import { useT } from "@/i18n/i18n-provider";

type Account = components["schemas"]["Account"];
type Transaction = components["schemas"]["Transaction"];

interface TradeSubmitInput {
  draft: TradeDraft;
  brokerage: Account | undefined;
  instrument: string | null;
  payer: Account | undefined;
  rate: string | null;
  base: string | undefined;
  cashCurrency: string | undefined;
  exchangeRate: string | null;
  taxes: number;
  // The refusal of a sale above the position, already worded.
  limit: string | null;
  correction: TradeCorrection | undefined;
  clearStored: () => void;
}

// The write of the form: it checks the fields, sends a new trade or a correction, and keeps the
// errors and the summary the server or the check returned.
export function useTradeSubmit(input: TradeSubmitInput) {
  const t = useT();
  const record = useRecordTrade();
  const correct = useCorrectTrade();

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<string | null>(null);

  const submit = async (): Promise<Transaction | null> => {
    const { draft, brokerage, instrument, payer, rate, base, correction } =
      input;

    const writeOff = draft.side === "write_off";
    const opening = draft.side === "opening";
    const priced = opening
      ? rate !== null
      : payer !== undefined && rate !== null;

    const keys = tradeProblems({
      draft,
      hasBrokerage: brokerage !== undefined,
      instrument,
      hasPayer: payer !== undefined,
      rate,
      reason: correction?.reason,
    });
    const problems: Record<string, string> = Object.fromEntries(
      Object.entries(keys).map(([field, key]) => [field, t(key)]),
    );

    if (input.limit !== null) {
      problems.quantity = input.limit;
    }

    const incomplete =
      Object.keys(problems).length > 0 ||
      brokerage === undefined ||
      instrument === null ||
      (!writeOff && !priced) ||
      base === undefined;

    if (incomplete) {
      setErrors(problems);
      setSummary(t("entry.fixFields"));

      return null;
    }

    setErrors({});
    setSummary(null);

    const order = tradeOrder(draft, {
      brokerageId: brokerage.id,
      instrument,
      cashAccountId: opening ? undefined : payer?.id,
      rate,
      currency: input.cashCurrency ?? base,
      exchangeRate: input.exchangeRate,
      taxes: input.taxes,
    });

    try {
      if (correction !== undefined) {
        return await correct.mutateAsync({
          current: correction.transaction,
          body: {
            expected_version: correction.transaction.version,
            reason: correction.reason.trim(),
            trade: order,
          },
        });
      }

      const created = await record.mutateAsync(order);

      input.clearStored();

      return created;
    } catch (error) {
      if (error instanceof ProblemError) {
        setErrors(fieldErrors(error.problem));
      }

      setSummary(errorText(error, t));

      return null;
    }
  };

  return {
    errors,
    summary,
    submit,
    pending: record.isPending || correct.isPending,
  };
}
