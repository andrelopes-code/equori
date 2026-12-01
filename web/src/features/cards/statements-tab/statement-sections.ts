import { groupStatements } from "@/features/cards/model/statement-groups";
import type { Statement } from "@/features/cards/model/statement-groups";
import { statementAmount } from "@/features/cards/statements-tab/statement-amount";

export interface StatementSections {
  // The statement that asks for action first, else the open one (PS2).
  lead: Statement | undefined;
  // How far the open statement's cycle has run, in percent, and the days to its closing; only when
  // the open statement leads and a statement precedes it (PS3).
  cycle: { share: number; left: number } | undefined;
  // The other statements that ask for action, then the open one when it does not lead (PS4).
  rows: Statement[];
  // The statements after the open one, oldest first (PS5).
  upcoming: Statement[];
  // The rest, newest first, each with its amount as a share of the largest, in percent (PS6).
  past: { statement: Statement; share: number }[];
}

const urgency: Partial<Record<Statement["status"], number>> = {
  overdue: 0,
  closed: 1,
  partially_paid: 2,
};

const millisecondsPerDay = 86_400_000;

// The statements of a card as the phone reads them (spec 2026-12-01-phone-statements-design).
export function statementSections(
  ascending: readonly Statement[],
  today: string,
): StatementSections {
  const { current, upcoming, past } = groupStatements([...ascending]);
  const action = past.filter(asksForAction).sort(byUrgency);
  const history = past.filter((s) => !asksForAction(s));
  const [first, ...others] = action;
  const lead = first ?? current;
  const openRow = first !== undefined && current !== undefined ? [current] : [];
  const previous = past[0];
  const cycle =
    first === undefined && current !== undefined && previous !== undefined
      ? cycleOf(previous.closing_date, current.closing_date, today)
      : undefined;

  return {
    lead,
    cycle,
    rows: [...others, ...openRow],
    upcoming,
    past: shares(history),
  };
}

// PS1: overdue, closed or partly paid, with something still unpaid.
export function asksForAction(s: Statement): boolean {
  return urgency[s.status] !== undefined && s.unpaid.amount > 0;
}

function byUrgency(a: Statement, b: Statement): number {
  const rank = (urgency[a.status] ?? 0) - (urgency[b.status] ?? 0);

  return rank !== 0 ? rank : a.due_date.localeCompare(b.due_date);
}

function cycleOf(
  start: string,
  closing: string,
  today: string,
): { share: number; left: number } {
  const span = daysBetween(start, closing);
  const gone = Math.min(span, Math.max(0, daysBetween(start, today)));

  return {
    share: Math.round((gone * 1000) / span) / 10,
    left: daysBetween(today, closing),
  };
}

function shares(history: Statement[]): StatementSections["past"] {
  const amounts = history.map((s) => statementAmount(s).amount);
  const top = Math.max(0, ...amounts);

  return history.map((statement, index) => ({
    statement,
    share:
      top === 0 ? 0 : Math.round(((amounts[index] ?? 0) * 1000) / top) / 10,
  }));
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / millisecondsPerDay);
}
