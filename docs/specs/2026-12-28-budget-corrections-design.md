# Budget corrections and the direction of a target

- Date: 2026-12-28
- Amendment: A280. Amends A130 and section 5 of `docs/specs/2026-10-27-budget-plan-design.md`, E7, E9, E16 and S750 of `docs/specs/2026-11-26-budget-end-design.md`, and A233 and section 5 (Track) of `docs/specs/2026-11-15-income-buckets-design.md`.
- Owner, 2026-12-28: a member corrects a budget in any month; Track states that the savings bucket has a minimum to reach.

## 1. Problem

- "Change amount" in Track accepts only a month after the latest version. With a version in December, the amount of December is refused there and accepted in Plan.
- Plan refuses every month before the current one, and so does the end of a budget. A budget entered wrong in November stays wrong.
- The gauge of a bucket has two states, missed and not missed. In an open month, a savings bucket below its target is not missed, so it is drawn in the color the legend names "kept to the target".
- The target of a ceiling and the target of the savings bucket read the same: "target {amount}".

## 2. Rules

- BC1. `addBudgetAmount` takes any month. It replaces the version of that month, an end included, or inserts one. The other versions stay. A month before the first version starts the budget in that month.
- BC2. `saveBudgetPlan` takes any month up to today + 12 months. The rest of A130 stays.
- BC3. `endBudget` takes any month after the first version, up to today + 12 months. The confirmation lists what the end removes, as before.
- BC4. The amount dialog opens on the month of the screen with the amount in force in that month. It states the months the new amount covers: from the month on, or up to the month before the next version.
- BC5. Plan is editable in every month. The save bar states the months the amounts cover.
- BC6. In Track a ceiling reads "at most {amount}" and every other measure "at least {amount}".
- BC7. The gauge has three states: solid when the counted amount meets the target, outlined and pale while an open month is below a minimum, hatched in the danger tone when the target is missed. The pale state is the one the legend names "in progress". The panel of the entries of a bucket takes the danger tone only for a missed target.
- BC8. The verdict of an open month with no ceiling passed counts the buckets below their minimum.
- BC9. `kept` of `get_budgets_and_goals` kind `split` is absent while an open month is below a minimum.

A correction of a past month changes the planned amounts of that month and of the following months up to the next version, and the balance a rollover budget carries. Transactions do not change.

## 3. Out of scope

- An amount for one month alone. A second version in the next month restores the previous amount.
- The terms of a schedule, whose latest version is already revised or removed (A269).

## 4. Cross-cutting questions

- R1: No regional value.
- R2: Does not apply: no regional value.
- R3: Does not apply: no value set.
- R4: Does not apply: no extension point.
- R5: The texts of the dialog, the targets, the verdict and the legend, in pt-BR and en.
- R6: Months through `formatMonthTitle`, amounts through `useMoneyFormat()`.
- C1: No new amount is stored or computed.
- C2: Does not apply: a budget holds the base currency alone.
- C3: Does not apply: as C2.
- C4: The currency of the dialog comes from the versions of the budget.
- T1: A month is written YYYY-MM; "today" comes from `platform/clock` for the horizon.
- T2: Does not apply: no business day.
- B1: No table.
- B2: No new operation; the three keep the role `write`.
- B3: Does not apply: no setting.
- D1: No table.
- D2: No schema change: `(budget_id, effective_from)` already allows one version per month.
- D3: Does not apply: a budget is a plan, not a recorded fact.
- D4: The member confirms each proposal of the assistant.
- D5: Does not apply: no field in the diagnostic file.
- S1: No new operation. The summaries of the three change.
- S2: Does not apply: Planning is desktop-only (ADR 027, S3).
- S3: `budgets` and `income_split`; the help page Plan your budgets.
- S4: `set_budget_amount`, `save_plan` and `end_budget` follow the same rules; the preview of `set_budget_amount` states the amount in force in its month.
- X1: S815 to S818.
- X2: Does not apply: no regional value and one currency.

## 5. Scenarios

- S815. Today 2026-12-28. Food 1,800.00 from 2026-10 with rollover and 2,000.00 from 2026-12. The amount 2,500.00 from 2026-12 replaces the version; 1,000.00 from 2026-11 adds one between the two; 1,500.00 from 2026-09 starts the budget in September. An end in 2027-02 replaced by 900.00 resumes the budget.
- S816. Today 2026-12-28. Food 1,800.00 from 2026-10 and 2,000.00 from 2026-12. Saving the plan of 2026-11 with 1,200.00 changes November alone. A month after today + 12 months is a 422 on `month`.
- S817. Today 2026-12-28. Food 1,800.00 from 2026-10 ends from 2026-11: October keeps its amount, and November and December hold no budget.
- S818. The preview of `set_budget_amount` for 2026-11 on the budget of S816 reads 1,800.00 before, not the 2,000.00 of the latest version.
