import type { components } from "@/api/schema.gen";
import { ItemRows } from "@/features/assistant/proposal/bodies/item-rows";
import { useT } from "@/i18n/i18n-provider";

type Line = components["schemas"]["AssistantPreviewLine"];

interface EntryLinesProps {
  lines: readonly Line[];
}

// What each account of a transaction gains or loses, with the class that gives the amount its
// meaning: more income, more expense, more money or more debt (A279 AE4, AE5).
export function EntryLines({ lines }: EntryLinesProps) {
  const t = useT();

  if (lines.length === 0) return null;

  const items = lines.map((line) => ({
    description: line.name,
    account: t(`assistant.value.class.${line.class}`),
    amount: line.amount,
  }));

  return <ItemRows role="lines" items={items} />;
}
