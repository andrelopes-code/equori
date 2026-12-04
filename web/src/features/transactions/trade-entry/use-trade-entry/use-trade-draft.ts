import { useEffect, useState } from "react";

import {
  clearDraft,
  readStored,
  writeDraft,
} from "@/features/transactions/entry-model/form-draft";
import type { NewTransactionSearch } from "@/features/transactions/model/search";
import {
  emptyTrade,
  isTradeDraft,
  storedTrade,
  tradePreset,
} from "@/features/transactions/trade-entry/trade-draft";
import type { TradeDraft } from "@/features/transactions/trade-entry/trade-draft";
import { useToday } from "@/i18n/today";

const draftKey = "new-trade";

interface TradeDraftOptions {
  // The form a correction opens on; a correction keeps no draft in the browser (A227 IC10).
  start: TradeDraft | undefined;
  brokerageId: string | null;
  presets: NewTransactionSearch;
}

// The trade being typed, kept in the browser between visits until it is recorded or discarded.
export function useTradeDraft({
  start,
  brokerageId,
  presets,
}: TradeDraftOptions) {
  const today = useToday();

  const [draft, setDraft] = useState<TradeDraft>(
    () => start ?? storedOrNew(today, brokerageId, presets),
  );

  const correcting = start !== undefined;

  useEffect(() => {
    if (!correcting) {
      writeDraft(draftKey, draft);
    }
  }, [draft, correcting]);

  const clearStored = () => {
    clearDraft(draftKey);
  };

  return { draft, setDraft, clearStored };
}

// The stored draft, or an empty one; the brokerage of the route and the presets of its search
// apply on top.
function storedOrNew(
  today: string,
  brokerageId: string | null,
  presets: NewTransactionSearch,
): TradeDraft {
  const stored = readStored(draftKey);

  const start = isTradeDraft(stored)
    ? storedTrade(stored, today)
    : emptyTrade(today);

  return {
    ...start,
    brokerageId: brokerageId ?? start.brokerageId,
    ...tradePreset(presets),
  };
}
