import {
  PageHeader,
  PageHeaderHeading,
  PageHeaderMarks,
  PageHeaderSubheading,
  PageHeaderTitle,
  PageHeaderTitleArea,
  PageHeaderTitleRow,
} from "@slotted/react/page-header";
import { Tag } from "@slotted/react/tag";
import { toast } from "@slotted/react/toast";
import { Link as RouterLink } from "@tanstack/react-router";

import type { components } from "@/api/schema.gen";
import { errorText } from "@/api/problem";
import { useRemoveStatementFacts } from "@/features/cards/api";
import { StatementActions } from "@/features/cards/statement-header/statement-actions";
import { statementCommands } from "@/features/cards/statement-header/statement-commands";
import { StatementNotice } from "@/features/cards/statement-header/statement-notice";
import {
  statementStatusTone,
  statementStatusWords,
} from "@/features/cards/model/statement-words";
import {
  formatDate,
  formatDayMonthNumeric,
  formatMonthSlashYear,
  formatMonthTitle,
} from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { PageBack } from "@/ui/navigation/page-back";
import { compactQuery, useMediaQuery } from "@/ui/runtime/use-media-query";

type Statement = components["schemas"]["StatementDetail"];

export type StatementDialog = "pay" | "finance" | "reconcile" | "facts";

interface StatementHeaderProps {
  accountId: string;
  statementId: string;
  statement: Statement | undefined;
  around: { previous?: string; next?: string };
  scale: (code: string) => number;
  onDialog: (dialog: StatementDialog) => void;
}

// The statement's title, state and terms, the steps to its neighbours, and the commands its
// state allows. Below 600 px the month and the terms take their short forms, and what the
// statement owes is a notice that opens the payment (spec 2026-12-03-phone-page-header-design, PH4).
export function StatementHeader({
  accountId,
  statementId,
  statement: s,
  around,
  scale,
  onDialog,
}: StatementHeaderProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const remove = useRemoveStatementFacts();
  const compact = useMediaQuery(compactQuery);

  const dates = compact ? formatDayMonthNumeric : formatDate;

  function handleRemoveFacts() {
    remove.mutateAsync(statementId).catch((caught: unknown) => {
      toast.show({ tone: "danger", title: errorText(caught, t) });
    });
  }

  function handlePay() {
    onDialog("pay");
  }

  return (
    <PageHeader size="lg">
      <PageHeaderTitleArea>
        <PageBack
          render={(props) => (
            <RouterLink
              {...props}
              to="/cards/$accountId"
              params={{ accountId }}
            />
          )}
        >
          {t("nav.cards")}
        </PageBack>
        <PageHeaderTitleRow>
          <PageHeaderTitle>
            <PageHeaderHeading>
              {s === undefined
                ? t("statement.title")
                : t(compact ? "statement.titleShort" : "statement.titleOf", {
                    month: (compact ? formatMonthSlashYear : formatMonthTitle)(
                      s.reference,
                      locale,
                    ),
                  })}
            </PageHeaderHeading>
            {s !== undefined && (
              <PageHeaderMarks>
                <Tag size="sm" tone={statementStatusTone[s.status]}>
                  {t(statementStatusWords[s.status])}
                </Tag>
                {s.reconciled && (
                  <Tag size="sm" tone="success">
                    {t("statement.reconciled")}
                  </Tag>
                )}
              </PageHeaderMarks>
            )}
            {s !== undefined && (
              <PageHeaderSubheading>
                {t(compact ? "card.cycleLine" : "cards.closesDue", {
                  closing: dates(s.closing_date, locale),
                  due: dates(s.due_date, locale),
                })}
              </PageHeaderSubheading>
            )}
          </PageHeaderTitle>
          <StatementActions
            accountId={accountId}
            around={around}
            commands={statementCommands(s)}
            compact={compact}
            removable={s?.institution?.source === "owner"}
            onDialog={onDialog}
            onRemoveFacts={handleRemoveFacts}
          />
        </PageHeaderTitleRow>
        {compact && s !== undefined && (
          <StatementNotice statement={s} scale={scale} onPay={handlePay} />
        )}
      </PageHeaderTitleArea>
    </PageHeader>
  );
}
