import type { components } from "@/api/schema.gen";
import {
  statementAmount,
  statementUnpaid,
} from "@/features/cards/model/statement-amount";
import { AwaitingFigure } from "@/features/cards/statement-figures/awaiting-figure";
import { formatDate } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import type { TFunction } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";
import { FigureCard } from "@/ui/display/figure-card";
import { FigureGrid } from "@/ui/display/figure-grid";

type Statement = components["schemas"]["StatementDetail"];

export interface StatementSummaryProps {
  statement: Statement;
  scale: (code: string) => number;
}

// The figures of a statement as peers (spec 2026-12-01-phone-statement-detail-design, SD1 to
// SD4): its total and where it stands, what is still owed, the institution's total when known,
// and what waits for the bank (A170). An open statement leaves out the previous one not yet due,
// as the list of statements does (A138).
export function StatementSummary({
  statement: s,
  scale,
}: StatementSummaryProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const fmt = useMoneyFormat();

  const date = (iso: string) => formatDate(iso, locale);
  const amount = (m: Statement["amount_due"]) => ({
    money: m,
    scale: scale(m.currency),
  });
  const overdue = s.status === "overdue";
  const minimum = s.institution?.minimum;
  const institution = s.institution;
  const difference = s.amount_difference?.amount ?? 0;

  return (
    <FigureGrid label={t("statement.figures")}>
      <FigureCard
        label={t("statement.figure.total")}
        value={amount(statementAmount(s))}
        note={standing(s, t, date)}
      />
      <FigureCard
        label={t("statement.figure.owed")}
        value={amount(statementUnpaid(s))}
        note={owedNote(
          s,
          t,
          date,
          minimum && fmt.money(minimum, scale(minimum.currency)),
        )}
        attention={overdue ? "danger" : undefined}
      />
      {institution !== undefined && (
        <FigureCard
          label={t("statement.figure.bank")}
          value={amount(institution.total)}
          note={
            difference === 0 || s.amount_difference === undefined
              ? t("statement.note.matches")
              : t("statement.note.differs", {
                  amount: fmt.money(
                    s.amount_difference,
                    scale(s.amount_difference.currency),
                  ),
                })
          }
          attention={difference === 0 ? undefined : "warning"}
        />
      )}
      <AwaitingFigure statement={s} scale={scale} />
    </FigureGrid>
  );
}

// Where the statement stands, under its total (SD2).
function standing(
  s: Statement,
  t: TFunction,
  date: (iso: string) => string,
): string {
  if (s.status === "open")
    return t("statement.note.closesOn", { date: date(s.closing_date) });

  if (s.status === "paid") return t("statement.note.paid");

  if (s.status === "financed") return t("statement.status.financed");

  return t("statement.note.dueOn", { date: date(s.due_date) });
}

// What the owed figure says (SD3): overdue since when, nothing to pay, the minimum payment, or
// the due date.
function owedNote(
  s: Statement,
  t: TFunction,
  date: (iso: string) => string,
  minimum: string | undefined,
): string {
  if (s.status === "overdue")
    return t("statement.overdueSince", { date: date(s.due_date) });

  if (statementUnpaid(s).amount === 0) return t("statement.note.nothingOwed");

  if (minimum !== undefined) return t("statement.minimum", { amount: minimum });

  return t("statement.note.dueOn", { date: date(s.due_date) });
}
