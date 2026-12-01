# Installment plans of a card on a phone

Below 600 px each plan took four lines (the progress and the last statement, "A faturar", a status tag) beside a 24 px button that opened it. In the compact size class the plans tab now reads in the language of the statements tab (`docs/specs/2026-12-01-phone-statements-design.md`): one section of running plans, one of ended plans, rows of 4rem that open the plan.

Mock: `docs/superpowers/mocks/2026-12-01-phone-plans-design/` (concept A; concept B overlapped its second line at 320 px). The desk keeps its table.

## Rules

| ID | Rule |
|---|---|
| PP1 | "Em andamento" holds the active plans with installments still to bill, the one whose last installment comes first on top. |
| PP2 | "Encerrados" holds the anticipated, cancelled and fully billed plans, in the order the statements name them. |
| PP3 | A running plan's row: the purchase and the installment's amount on the first line; "{billed} de {count} · faltam {amount}" and a 3rem bar of the installments billed on the second, the bar under the amount. Below 22rem of list width the bar is 1.5rem. |
| PP4 | An ended plan's row: the purchase and the installment's amount; "Antecipado" in the success tone, "Cancelado", or "Concluído em {month}". |
| PP5 | The whole row is the button that opens the plan's drawer. While a plan is read, the list shows placeholder rows. |

## Cross-cutting questions

- R5: New keys `plans.running`, `plans.endedHeading`, `plans.runningLine`, `plans.endedOn`, in pt-BR and en.
- R6: The month through `formatReferenceMonth`.
- C4: Amounts go through `useMoneyFormat()`.
- R1 to R4, C1 to C3, T1, T2: Does not apply.
- B1 to B3, D1 to D5, S1: Does not apply.
- S2: Phone route `/cards/$accountId`, tab "Parcelamentos", kind "Record work" (mobile.md M1).
- S3: Does not apply: the row opens the same drawer.
- S4, X1, X2: Does not apply.
