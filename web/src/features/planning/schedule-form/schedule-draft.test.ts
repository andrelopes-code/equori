import { describe, expect, it } from "vitest";

import {
  draftFromPreset,
  draftProblems,
  emptyDraft,
  scheduleInput,
  type ScheduleDraft,
} from "@/features/planning/schedule-form/schedule-draft";

const accountID = "a0000000-0000-4000-8000-000000000001";
const categoryID = "a0000000-0000-4000-8000-000000000002";
const payeeID = "a0000000-0000-4000-8000-000000000003";

function filled(patch: Partial<ScheduleDraft> = {}): ScheduleDraft {
  return {
    ...emptyDraft("2026-11-04"),
    description: " Salary ",
    amount: 500000,
    accountID,
    counterpartID: categoryID,
    ...patch,
  };
}

describe("emptyDraft", () => {
  it("starts a monthly rule on the day and date given", () => {
    expect(emptyDraft("2026-11-04")).toMatchObject({
      kind: "bill",
      accountID: null,
      counterpartID: null,
      payeeID: null,
      description: "",
      amount: 0,
      calendar: null,
      toleranceBP: 1000,
      graceDays: 3,
      windowDays: 7,
      recurrence: {
        frequency: "monthly",
        interval: 1,
        day_of_month: 4,
        adjustment: "none",
        start: "2026-11-04",
      },
    });
  });
});

describe("draftProblems", () => {
  it("reports the four required fields of an empty draft", () => {
    expect(draftProblems(emptyDraft("2026-11-04"))).toEqual({
      description: "schedule.required.description",
      amount: "schedule.required.amount",
      account_id: "schedule.required.account",
      counterpart_id: "schedule.required.counterpart",
    });
  });

  it("reports a blank description and reports nothing for a filled draft", () => {
    expect(draftProblems(filled({ description: "   " }))).toEqual({
      description: "schedule.required.description",
    });
    expect(draftProblems(filled())).toEqual({});
  });
});

describe("scheduleInput", () => {
  const ctx = { currency: "BRL", defaultCalendar: "br_banking" };

  it("trims the description and sends the amount in the currency", () => {
    expect(scheduleInput(filled(), ctx)).toMatchObject({
      kind: "bill",
      account_id: accountID,
      counterpart_id: categoryID,
      description: "Salary",
      amount: { amount: 500000, currency: "BRL" },
      match_tolerance_bp: 1000,
      grace_days: 3,
      match_window_days: 7,
    });
  });

  it("returns null without an account or a counterpart", () => {
    expect(scheduleInput(filled({ accountID: null }), ctx)).toBeNull();
    expect(scheduleInput(filled({ counterpartID: null }), ctx)).toBeNull();
  });

  it("sends the payee for a category kind and leaves it out for a transfer", () => {
    expect(scheduleInput(filled({ payeeID }), ctx)).toHaveProperty(
      "payee_id",
      payeeID,
    );
    expect(
      scheduleInput(filled({ kind: "transfer", payeeID }), ctx),
    ).not.toHaveProperty("payee_id");
  });

  it("omits the calendar when it is unset or the region's", () => {
    expect(scheduleInput(filled(), ctx)).not.toHaveProperty("calendar");
    expect(
      scheduleInput(filled({ calendar: "br_banking" }), ctx),
    ).not.toHaveProperty("calendar");
    expect(
      scheduleInput(filled({ calendar: "us_federal" }), ctx),
    ).toHaveProperty("calendar", "us_federal");
  });
});

// Planning coherence A255: a goal card opens the form on a saving for the goal.
describe("draftFromPreset", () => {
  const goalID = "a0000000-0000-4000-8000-000000000009";

  it("fills the fields a preset names and sends the goal of a saving", () => {
    const draft = draftFromPreset(
      {
        kind: "savings",
        counterpart: categoryID,
        amount: 50000,
        goal: goalID,
        description: "Trip",
      },
      "2026-11-04",
    );

    expect(draft).toMatchObject({
      kind: "savings",
      counterpartID: categoryID,
      amount: 50000,
      goalID,
      description: "Trip",
      accountID: null,
    });
    expect(
      scheduleInput(
        { ...draft, accountID },
        { currency: "BRL", defaultCalendar: undefined },
      )?.goal_id,
    ).toBe(goalID);
  });

  it("is the empty draft without a preset, and a bill sends no goal", () => {
    expect(draftFromPreset({}, "2026-11-04")).toEqual(emptyDraft("2026-11-04"));
    expect(
      scheduleInput(filled({ goalID }), {
        currency: "BRL",
        defaultCalendar: undefined,
      }),
    ).not.toHaveProperty("goal_id");
  });
});

// Schedule brokerage A278: a saving without a goal names the brokerage it funds.
describe("scheduleInput brokerage", () => {
  const ctx = { currency: "BRL", defaultCalendar: undefined };
  const brokerageID = "a0000000-0000-4000-8000-000000000010";
  const goalID = "a0000000-0000-4000-8000-000000000009";

  it("starts with no brokerage", () => {
    expect(emptyDraft("2026-11-04").brokerageID).toBeNull();
  });

  it("sends the brokerage of a saving", () => {
    expect(
      scheduleInput(filled({ kind: "savings", brokerageID }), ctx),
    ).toHaveProperty("brokerage_id", brokerageID);
  });

  it("leaves it out of a transfer and of a saving for a goal", () => {
    expect(
      scheduleInput(filled({ kind: "transfer", brokerageID }), ctx),
    ).not.toHaveProperty("brokerage_id");
    expect(
      scheduleInput(filled({ kind: "savings", brokerageID, goalID }), ctx),
    ).not.toHaveProperty("brokerage_id");
  });
});
