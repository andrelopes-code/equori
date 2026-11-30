import { useState } from "react";

import { ProblemError, errorText, fieldErrors } from "@/api/problem";
import { useSetTradeCosts } from "@/features/transactions/api";
import type { NoteCostsGroup } from "@/features/transactions/note-costs/note-costs-groups";
import { useT } from "@/i18n/i18n-provider";

// The draft of the costs of one note and the write that sets them (TC5): the costs go to the
// first order, and the server splits them among the trades of the note.
export function useNoteCosts(group: NoteCostsGroup, onDone: () => void) {
  const t = useT();
  const set = useSetTradeCosts();

  const [fees, setFees] = useState(0);
  const [taxes, setTaxes] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<string | null>(null);

  async function submit() {
    const first = group.orders[0];
    if (first === undefined) return;

    setErrors({});
    setSummary(null);
    try {
      await set.mutateAsync({
        id: first.transactionId,
        body: {
          fees: { amount: fees, currency: group.currency },
          ...(group.sale
            ? { taxes: { amount: taxes, currency: group.currency } }
            : {}),
        },
      });
      onDone();
    } catch (error) {
      const fields =
        error instanceof ProblemError ? fieldErrors(error.problem) : {};
      setErrors(fields);
      if (fields.fees === undefined && fields.taxes === undefined) {
        setSummary(errorText(error, t));
      }
    }
  }

  function reset() {
    setFees(0);
    setTaxes(0);
    setErrors({});
    setSummary(null);
  }

  return {
    fees,
    taxes,
    errors,
    summary,
    pending: set.isPending,
    setFees,
    setTaxes,
    submit,
    reset,
  };
}

export type NoteCosts = ReturnType<typeof useNoteCosts>;
