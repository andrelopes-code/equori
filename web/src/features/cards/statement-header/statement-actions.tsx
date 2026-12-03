import { Button } from "@slotted/react/button";
import { ButtonGroup } from "@slotted/react/button-group";
import { PageHeaderActions } from "@slotted/react/page-header";

import type { StatementCommands } from "@/features/cards/statement-header/statement-commands";
import type { StatementDialog } from "@/features/cards/statement-header/statement-header";
import { StatementMenu } from "@/features/cards/statement-header/statement-menu";
import { StatementStep } from "@/features/cards/statement-header/statement-step";
import { HelpLink } from "@/features/help";
import { useT } from "@/i18n/i18n-provider";

export interface StatementActionsProps {
  accountId: string;
  around: { previous?: string; next?: string };
  commands: StatementCommands;
  compact: boolean;
  removable: boolean;
  onDialog: (dialog: StatementDialog) => void;
  onRemoveFacts: () => void;
}

// The steps to the neighbouring statements, the help, then the commands from the lightest to the
// payment. Below 600 px the commands and the help move into the menu: a labelled command takes
// the title's width (spec 2026-12-03-phone-page-header-design, PH2).
export function StatementActions({
  accountId,
  around,
  commands,
  compact,
  removable,
  onDialog,
  onRemoveFacts,
}: StatementActionsProps) {
  const t = useT();

  const labelled = compact ? undefined : commands;

  return (
    <PageHeaderActions>
      <ButtonGroup
        aria-label={t("statement.steps")}
        variant="outline"
        tone="secondary"
      >
        <StatementStep
          accountId={accountId}
          statementId={around.previous}
          label={t("statement.previous")}
          direction="previous"
        />
        <StatementStep
          accountId={accountId}
          statementId={around.next}
          label={t("statement.next")}
          direction="next"
        />
      </ButtonGroup>
      {!compact && <HelpLink page="statement" />}
      {labelled?.finance === true && (
        <Button
          variant="outline"
          tone="secondary"
          onClick={() => {
            onDialog("finance");
          }}
        >
          {t("statement.finance")}
        </Button>
      )}
      {labelled?.reconcile === true && (
        <Button
          variant="outline"
          tone="secondary"
          onClick={() => {
            onDialog("reconcile");
          }}
        >
          {t("statement.reconcile")}
        </Button>
      )}
      {labelled?.facts === true && (
        <Button
          variant="outline"
          tone="secondary"
          onClick={() => {
            onDialog("facts");
          }}
        >
          {t("statement.facts")}
        </Button>
      )}
      {labelled?.pay === true && (
        <Button
          onClick={() => {
            onDialog("pay");
          }}
        >
          {t("statement.pay")}
        </Button>
      )}
      <StatementMenu
        commands={compact ? commands : undefined}
        help={compact}
        removable={removable}
        onDialog={onDialog}
        onRemoveFacts={onRemoveFacts}
      />
    </PageHeaderActions>
  );
}
