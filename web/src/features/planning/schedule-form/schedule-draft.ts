import type { components } from "@/api/schema.gen";
import type { MessageKey } from "@/i18n/catalog.en";

export type ScheduleKind = components["schemas"]["ScheduleKind"];
export type Recurrence = components["schemas"]["Recurrence"];
type ScheduleInput = components["schemas"]["ScheduleInput"];

// The server's defaults (ScheduleInput), shown so the reader sees what is sent.
const defaultToleranceBP = 1000;
const defaultGraceDays = 3;
const defaultWindowDays = 7;

export interface ScheduleDraft {
  kind: ScheduleKind;
  accountID: string | null;
  counterpartID: string | null;
  payeeID: string | null;
  // The goal that holds the counterpart by amount: each occurrence sets its amount aside for it
  // (planning coherence A255). Null without one.
  goalID: string | null;
  // The brokerage a saving without a goal funds: the plan counts it as a contribution to it
  // (schedule brokerage A278). Null without one.
  brokerageID: string | null;
  description: string;
  amount: number;
  recurrence: Recurrence;
  // Null until the reader picks one; the server then applies the calendar of the region.
  calendar: string | null;
  toleranceBP: number;
  graceDays: number;
  windowDays: number;
}

export interface ScheduleInputContext {
  currency: string;
  defaultCalendar: string | undefined;
}

export function emptyDraft(today: string): ScheduleDraft {
  return {
    kind: "bill",
    accountID: null,
    counterpartID: null,
    payeeID: null,
    goalID: null,
    brokerageID: null,
    description: "",
    amount: 0,
    recurrence: {
      frequency: "monthly",
      interval: 1,
      day_of_month: Number(today.slice(8, 10)),
      adjustment: "none",
      start: today,
    },
    calendar: null,
    toleranceBP: defaultToleranceBP,
    graceDays: defaultGraceDays,
    windowDays: defaultWindowDays,
  };
}

// What a screen asks the form to open with: a saving into an account, for a goal.
export interface SchedulePreset {
  kind?: "savings";
  counterpart?: string;
  amount?: number;
  goal?: string;
  description?: string;
}

// The empty draft with the fields a preset names.
export function draftFromPreset(
  preset: SchedulePreset,
  today: string,
): ScheduleDraft {
  const base = emptyDraft(today);

  return {
    ...base,
    kind: preset.kind ?? base.kind,
    counterpartID: preset.counterpart ?? null,
    amount: preset.amount ?? 0,
    goalID: preset.goal ?? null,
    description: preset.description ?? "",
  };
}

// A schedule's counterpart: a category for a bill, a subscription or an income, another balance
// account for a transfer or a saving.
export function takesCategory(kind: ScheduleKind): boolean {
  return kind === "bill" || kind === "subscription" || kind === "income";
}

// Whether the draft can name the brokerage it funds: a saving without a goal (A278, SB1).
export function fundsBrokerage(draft: ScheduleDraft): boolean {
  return draft.kind === "savings" && draft.goalID === null;
}

export function draftProblems(
  draft: ScheduleDraft,
): Partial<
  Record<"description" | "amount" | "account_id" | "counterpart_id", MessageKey>
> {
  return {
    ...(draft.description.trim() === ""
      ? { description: "schedule.required.description" as const }
      : {}),
    ...(draft.amount <= 0
      ? { amount: "schedule.required.amount" as const }
      : {}),
    ...(draft.accountID === null
      ? { account_id: "schedule.required.account" as const }
      : {}),
    ...(draft.counterpartID === null
      ? { counterpart_id: "schedule.required.counterpart" as const }
      : {}),
  };
}

export function scheduleInput(
  draft: ScheduleDraft,
  ctx: ScheduleInputContext,
): ScheduleInput | null {
  if (draft.accountID === null || draft.counterpartID === null) return null;

  const calendar = draft.calendar ?? ctx.defaultCalendar ?? "";
  const sendsCalendar = calendar !== "" && calendar !== ctx.defaultCalendar;

  return {
    kind: draft.kind,
    account_id: draft.accountID,
    counterpart_id: draft.counterpartID,
    ...(draft.payeeID === null || !takesCategory(draft.kind)
      ? {}
      : { payee_id: draft.payeeID }),
    ...(draft.goalID === null || takesCategory(draft.kind)
      ? {}
      : { goal_id: draft.goalID }),
    ...(fundsBrokerage(draft) && draft.brokerageID !== null
      ? { brokerage_id: draft.brokerageID }
      : {}),
    description: draft.description.trim(),
    amount: { amount: draft.amount, currency: ctx.currency },
    recurrence: draft.recurrence,
    ...(sendsCalendar ? { calendar } : {}),
    match_tolerance_bp: draft.toleranceBP,
    grace_days: draft.graceDays,
    match_window_days: draft.windowDays,
  };
}
