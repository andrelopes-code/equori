import type { components } from "@/api/schema.gen";
import styles from "@/features/assistant/proposal/bodies/bodies.module.css";
import { EntryLines } from "@/features/assistant/proposal/bodies/entry-lines";
import { ItemRows } from "@/features/assistant/proposal/bodies/item-rows";
import {
  changeOf,
  changesWithout,
} from "@/features/assistant/proposal/preview-field";
import { ProposalChanges } from "@/features/assistant/proposal/proposal-changes";

type Preview = components["schemas"]["AssistantPreview"];

interface RecordBodyProps {
  preview: Preview;
}

// The transaction to record as one row built from its changes; the changes the row has no place
// for (category, tags, installments) stay field rows. The lines, when the preview has them, take
// the place of the account and the category.
export function RecordBody({ preview }: RecordBodyProps) {
  const lines = preview.lines ?? [];
  const lined = lines.length > 0;
  const date = changeOf(preview, "date")?.after?.date;
  const amount = changeOf(preview, "amount")?.after;
  const account = changeOf(preview, "account")?.after?.text;
  const item = {
    description: changeOf(preview, "description")?.after?.text ?? "",
    ...(date !== undefined && { date }),
    ...(amount !== undefined && { amount }),
    ...(account !== undefined && !lined && { account }),
  };
  const rest = changesWithout(preview, [
    "description",
    "date",
    "amount",
    "account",
    ...(lined ? ["category"] : []),
  ]);

  return (
    <div className={styles.body}>
      <ItemRows role="new" items={[item]} />

      <EntryLines lines={lines} />

      <ProposalChanges changes={rest} />
    </div>
  );
}
