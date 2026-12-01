import {
  ResultState,
  ResultStateContent,
  ResultStateTitle,
} from "@slotted/react/result-state";
import type { LinkOptions } from "@tanstack/react-router";
import { useId } from "react";

import type { Statement } from "@/features/cards/model/statement-groups";
import { statementAmount } from "@/features/cards/statements-tab/statement-amount";
import { StatementLead } from "@/features/cards/statements-tab/statement-lead";
import { statementLine } from "@/features/cards/statements-tab/statement-line";
import { StatementRow } from "@/features/cards/statements-tab/statement-row";
import {
  asksForAction,
  statementSections,
} from "@/features/cards/statements-tab/statement-sections";
import styles from "@/features/cards/statements-tab/statements-phone.module.css";
import { StatementsPlaceholder } from "@/features/cards/statements-tab/statements-placeholder";
import { UpcomingFold } from "@/features/cards/statements-tab/upcoming-fold";
import { formatMonthTitle } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useToday } from "@/i18n/today";
import { useMoneyFormat } from "@/privacy/use-money-format";

export interface StatementsPhoneProps {
  accountId: string;
  // Oldest first.
  statements: readonly Statement[];
  loading: boolean;
  scale: (code: string) => number;
}

// A card's statements on a phone: what asks for action, the open one, the coming ones folded, then
// the history (spec 2026-12-01-phone-statements-design).
export function StatementsPhone({
  accountId,
  statements,
  loading,
  scale,
}: StatementsPhoneProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const fmt = useMoneyFormat();
  const today = useToday();
  const headingId = useId();

  const money = (m: Statement["unpaid"]) => fmt.money(m, scale(m.currency));
  const sections = statementSections(statements, today);
  const context = { t, locale, money };
  const to = (s: Statement): LinkOptions => ({
    to: "/cards/$accountId/statements/$statementId",
    params: { accountId, statementId: s.id },
  });
  // What a statement that asks for action still owes; the amount of the statement otherwise.
  const shown = (s: Statement) =>
    asksForAction(s) ? s.unpaid : statementAmount(s);
  const lead = sections.lead;

  if (loading) return <StatementsPlaceholder />;

  if (statements.length === 0)
    return (
      <ResultState status="empty" reach="section">
        <ResultStateContent>
          <ResultStateTitle>{t("card.noStatements")}</ResultStateTitle>
        </ResultStateContent>
      </ResultState>
    );

  return (
    <div className={styles.list}>
      {(lead !== undefined || sections.upcoming.length > 0) && (
        <ul className={styles.panel} aria-label={t("card.statements.ongoing")}>
          {lead !== undefined && (
            <li>
              <StatementLead
                title={formatMonthTitle(lead.reference, locale)}
                money={shown(lead)}
                scale={scale(lead.unpaid.currency)}
                line={statementLine(lead, {
                  ...context,
                  left: sections.cycle?.left,
                })}
                cycle={sections.cycle?.share}
                to={to(lead)}
              />
            </li>
          )}

          {sections.rows.map((s) => (
            <li key={s.id}>
              <StatementRow
                title={formatMonthTitle(s.reference, locale)}
                amount={money(shown(s))}
                line={statementLine(s, context)}
                to={to(s)}
              />
            </li>
          ))}

          {sections.upcoming.length > 0 && (
            <UpcomingFold
              statements={sections.upcoming}
              money={money}
              to={to}
            />
          )}
        </ul>
      )}

      {sections.past.length > 0 && (
        <section className={styles.group} aria-labelledby={headingId}>
          <h3 className={styles.heading} id={headingId}>
            {t("card.statements.earlier")}
          </h3>
          <ul className={styles.panel} data-columns="share">
            {sections.past.map(({ statement, share }) => (
              <li key={statement.id}>
                <StatementRow
                  title={formatMonthTitle(statement.reference, locale)}
                  amount={money(shown(statement))}
                  line={statementLine(statement, context)}
                  share={share}
                  to={to(statement)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
