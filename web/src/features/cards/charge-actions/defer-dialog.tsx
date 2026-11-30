import { errorText } from "@/api/problem";
import type { components } from "@/api/schema.gen";
import { useDeferStatementPostings } from "@/features/cards/api";
import { useT } from "@/i18n/i18n-provider";
import { ConfirmDialog } from "@/ui/dialogs/confirm-dialog";

type StatementPosting = components["schemas"]["StatementPosting"];

export interface DeferDialogProps {
  statementId: string;
  line: StatementPosting;
  onCancel: () => void;
  onDone: () => void;
}

// A137: the owner moves one purchase the bank billed on the next statement; its date stays.
export function DeferDialog({
  statementId,
  line,
  onCancel,
  onDone,
}: DeferDialogProps) {
  const t = useT();
  const defer = useDeferStatementPostings();

  function handleConfirm() {
    defer.mutate(
      { id: statementId, transactionIds: [line.transaction_id] },
      { onSuccess: onDone },
    );
  }

  return (
    <ConfirmDialog
      tone="warning"
      title={t("statement.defer.title", { name: line.description })}
      description={t("statement.defer.description")}
      confirmLabel={t("statement.defer.confirm")}
      pending={defer.isPending}
      error={defer.isError ? errorText(defer.error, t) : null}
      onConfirm={handleConfirm}
      onCancel={onCancel}
    />
  );
}
