# Planning: the brokerage a savings schedule funds

- Date: 2026-12-04
- Amends: planning coherence (`docs/specs/2026-11-17-planning-coherence-design.md`), A253; amendment A278
- Owner, 2026-12-04: a monthly contribution paid by a Pix from one checking account to another checking account that pays the brokerage notes counts as savings and as a contribution; no account changes its kind.

## 1. Problem

A book pays its monthly contribution with a Pix from Mercado Pago (checking) to Banco Inter (checking). Banco Inter pays the notes of Inter Investimentos. The savings schedule of the contribution links the Pix, since a link requires the schedule's account and counterpart.

A253 takes `from` and `to` from the sets of the schedule's two accounts. Both accounts are in the spending set, so:

- the agenda leaves the contribution out of the close and of what stays free (`web/src/features/planning/agenda/month-close.ts`, `cashSign`);
- `savings` and `savings_brokerage` of the plan hold 0, so the bucket that takes savings plans nothing and the contribution plan offers no amount (`month-plan-hint.tsx`).

The real movement (A251) counts the notes, from Banco Inter into the holdings of the brokerage. The plan holds 0 while the real movement holds the notes.

## 2. Approaches

| Approach | Fails at |
|---|---|
| An account attribute that puts a checking account in the savings set | a checking account that pays notes and daily spending would count its spending money as set aside |
| A savings schedule between two spending accounts counts as savings | changes every existing schedule of that shape without a member's action; a member who keeps savings in checking gets a planned amount that no real movement ever meets; `savings_brokerage` stays 0 |
| A savings schedule names the brokerage it funds | one optional field per schedule |

Choice: the third (owner, 2026-12-04). It follows the precedent of A255, where a schedule with a goal takes the goal set as `to`. Evidence that would overturn it: a contribution that funds two brokerages from one schedule.

## 3. Rules

- SB1. A schedule of kind `savings` takes `brokerage_id`: an open asset account of the book, of kind `brokerage`, without a parent account. A holding has a brokerage parent, so it is refused. Any other account, another kind of schedule, or a schedule with `goal_id` is a 422 `validation_failed` on `brokerage_id`.
- SB2. Amends A253. A schedule with `brokerage_id` takes as `to` the set of that brokerage. `savings_brokerage` and `goal_deposits_brokerage` hold the part whose counterpart is of kind `brokerage` or whose schedule has `brokerage_id`. `moves` of the schedule carries that `to`, so the agenda counts the occurrence by A2 without a change to `month-close.ts`.
- SB3. `brokerage_id` changes no link. An occurrence is realized on the schedule's account and counterpart as before.
- SB4. `PATCH /schedules/{id}` takes `brokerage_id`: a UUID sets it, `null` clears it, and an absent field keeps it. The change applies to every occurrence of the schedule, because the plan is computed and not stored.
- SB5. `brokerage_id` holds no foreign key, as `account_id` and `counterpart_id`. A brokerage closed after the write keeps counting by its set.
- SB6. `list_schedules` and `manage_schedule` return `brokerage_name` in each schedule. `manage_schedule` takes no `brokerage_id`: measured on 2026-12-04, with that input the declarations of the catalog add 100,094 bytes, over the 100,000 of G12 (`docs/specs/2026-11-18-assistant-parity-and-br-instruments-design.md`). The input waits for the split of G12; until then the member sets the brokerage on the schedule screen (SB7).
- SB7. The schedule form shows the field "Brokerage" ("Corretora") for the kind `savings`, with the open top-level brokerage accounts of the book and "None" ("Nenhuma"). The schedule screen shows it beside the accounts; the action "Change brokerage" ("Alterar corretora") of its menu, offered for a saving without a goal, opens a dialog with the same field.
- SB8. The archive moves to version 42; a version 41 archive imports with a null `brokerage_id`.

## 4. Cross-cutting questions

- R1: No regional value.
- R2: Does not apply: no regional value.
- R3: Does not apply: no value set.
- R4: Does not apply: no extension point.
- R5: The catalog keys of SB7: the field label, its help line, the option "None", the menu action and the hint of its dialog, in pt-BR and en.
- R6: Does not apply: no new number or date on screen.
- C1: No new amount. `savings_brokerage` keeps its minor units in the base currency.
- C2: SB2 adds the occurrence amount to `savings_brokerage` valued as `expected_income` (A72), as for a counterpart of kind `brokerage`.
- C3: Does not apply: no amount is shown.
- C4: Does not apply: no amount is shown.
- T1: Does not apply: no date.
- T2: Does not apply: no business day.
- B1: No new table. `planning_schedule` gains `brokerage_id uuid NULL`; the table already holds `books_id`, and every query filters by it.
- B2: No new operation. `createSchedule` and `updateScheduleMatching` keep the role `write`.
- B3: Does not apply: no setting.
- D1: `planning_schedule` stays a fact of the export; the archive step `addScheduleBrokerage` writes `null` (SB8).
- D2: One goose migration adds the column.
- D3: Does not apply: no recorded fact changes.
- D4: Does not apply: no data from a bank, a file or a model.
- D5: Does not apply: no field in the diagnostic file.
- S1: No operation. `ScheduleInput`, `Schedule` and the body of `updateScheduleMatching` gain `brokerage_id`.
- S2: The phone draws the same form and schedule screen.
- S3: The guide articles `schedules_and_occurrences` and `contribution_plan` and the help page `schedule` state the field and its effect.
- S4: SB6. The assistant reads the brokerage of a schedule and does not set it.
- X1: S806 to S809 (section 5).
- X2: Does not apply: no regional or currency rule.

## 5. Scenarios and tests

Through the HTTP API, today 2026-11-12. Checking A and checking B in the spending set, brokerage Broker without a parent.

- S806 (SB2): a savings schedule of 1,000.00 from A to B with `brokerage_id` Broker plans `savings` 1,000.00 and `savings_brokerage` 1,000.00, and moves `spending>savings`; without `brokerage_id` it plans 0 and moves `spending>spending`.
- S807 (SB1): `brokerage_id` on a transfer, with a goal, pointing to a checking account, to a sub-account of a brokerage, to a closed brokerage or to an unknown account is a 422 on `brokerage_id`.
- S808 (SB4): `PATCH` with `brokerage_id` Broker moves a schedule without it to `spending>savings`; a `PATCH` without the field keeps it; `null` brings it back to `spending>spending`; a checking account is a 422 on `brokerage_id`.
- S809 (SB8): the archive of a book with the schedule of S806 imports with its `brokerage_id`; a version 41 archive imports with a null one.
