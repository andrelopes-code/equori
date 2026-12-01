import type { Statement } from "@/features/cards/model/statement-groups";
import { formatDayMonthNumeric, formatRelativeDays } from "@/i18n/format";
import type { TFunction } from "@/i18n/i18n-provider";

export interface StatementLine {
  text: string;
  tone: "danger" | "warning" | undefined;
}

export interface LineContext {
  t: TFunction;
  locale: string;
  money: (m: Statement["unpaid"]) => string;
  // Days to the closing of the open statement when its cycle is drawn (PS2).
  left?: number | undefined;
}

// The one line under a statement's month on a phone, or undefined when there is nothing to say: a
// paid statement whose institution agrees (spec 2026-12-01-phone-statements-design, PS2, PS6).
export function statementLine(
  s: Statement,
  { t, locale, money, left }: LineContext,
): StatementLine | undefined {
  const due = formatDayMonthNumeric(s.due_date, locale);

  if (s.status === "overdue")
    return { text: t("card.line.overdue", { date: due }), tone: "danger" };

  if (s.status === "closed")
    return { text: t("card.line.closed", { date: due }), tone: "warning" };

  if (s.status === "partially_paid")
    return {
      text: t("card.line.partial", { amount: money(s.unpaid) }),
      tone: "warning",
    };

  if (s.status === "open") return openLine(s, due, { t, locale, money, left });

  if (s.amount_difference !== undefined && s.amount_difference.amount !== 0)
    return {
      text: t("card.institutionDiffers", {
        amount: money(s.amount_difference),
      }),
      tone: "warning",
    };

  if (s.status === "financed")
    return { text: t("statement.status.financed"), tone: undefined };

  return undefined;
}

function openLine(
  s: Statement,
  due: string,
  { t, locale, left }: LineContext,
): StatementLine {
  if (left === undefined)
    return {
      text: t("card.cycleLine", {
        closing: formatDayMonthNumeric(s.closing_date, locale),
        due,
      }),
      tone: undefined,
    };

  return {
    text: t("card.line.closes", {
      when: formatRelativeDays(left, locale),
      due,
    }),
    tone: undefined,
  };
}
