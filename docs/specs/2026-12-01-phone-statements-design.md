# Statements of a card on a phone

Below 600 px the statements tab drew every statement as four lines: the cycle, "Em aberto", a status tag and the amount. Six coming statements of equal value stood before the open one, which was the seventh row. In the compact size class the tab now reads in the order the owner set on 2026-12-01: the statement that asks for action, the open one, the coming ones folded into one row, then the history.

Approved mock: `docs/superpowers/mocks/2026-12-01-phone-statements-design/` (concept B, owner, 2026-12-01). The desk keeps its table.

## Rules

| ID | Rule |
|---|---|
| PS1 | A statement asks for action when its status is `overdue`, `closed` or `partially_paid` and its unpaid amount is above zero. They come first, overdue before closed before partially paid, each group by due date, oldest first. |
| PS2 | The lead is the first statement that asks for action, else the open statement (the oldest `open` one). It shows the month, the amount at the figure size with the symbol and the cents smaller, and one line: "Vencida desde {date}" (danger), "Fechada · vence {date}" or "Paga em parte · faltam {amount}" (warning), or "Fecha {relative} · vence {date}" for the open one. A statement in a tone paints its amount and its line in the tone's text colour on the panel's own ground; the month stays muted (owner, 2026-12-01). An action statement's amount is what is still unpaid. |
| PS3 | The open statement in the lead draws its cycle: a bar from the closing of the statement before it to its own closing, filled up to today. Without a statement before it, no bar. |
| PS4 | The other statements that ask for action, then the open one when it is not the lead, are rows of 4rem: month and amount, and the line of PS2. |
| PS5 | The statements after the open one are one row that folds them: "{count} próximas faturas", "Parcelas até {month}", the sum of their open amounts, and a chevron under the sum. It opens in place into one row per statement. |
| PS6 | "Anteriores" lists the other statements, newest first. A paid statement is one line of 3.25rem: the month, a bar of its amount against the largest amount of the list, and the amount. The rows share their columns (`subgrid`): the bars stand in one column and the amounts end on one line, whatever their width. A financed statement or one whose institution reports another amount takes a second line in its tone. |
| PS7 | Every row and the lead open the statement. Amounts end on one vertical line. No text wraps; at 320 px no text truncates with five-digit amounts. |
| PS8 | On a phone the card's figures keep "Limite livre" and "Comprometido": the lead already holds the open statement or the one to pay, and each amount appears once (owner, 2026-12-01). |
| PS9 | On a phone the chart of billed and committed months stays off: the history draws each paid amount as a bar and the coming statements fold with their sum, so every value of the chart is already on the page. |
| PS10 | On a phone the analysis is one row per statement, newest first, or per category of a statement, by its last name: the name and the total over a bar of purchases, previous installments and charges on one scale for every row, the credits hatched over the bar's end so its solid part is the net. A legend in a fixed grid stands above; the table with the exact amounts folds under "Ver os valores". Each bar says every part to a screen reader. |

## Cross-cutting questions

- R5: New keys for the headings, the fold and the lines of PS2 and PS6, in pt-BR and en.
- R6: Dates through `formatDayMonthNumeric`, the relative closing through `formatRelativeDays`, the month through `formatMonthTitle`.
- C2, C4: The fold sums open amounts of one card, one currency. Amounts go through `useMoneyFormat()`.
- T1: Today comes from `useToday()`.
- R1 to R4, C1, C3, T2: Does not apply.
- B1 to B3, D1 to D5, S1: Does not apply: no table, operation, setting or data written.
- S2: Phone route `/cards/$accountId`, tab "Faturas", kind "Record work" (mobile.md M1).
- S3: Does not apply: the reader opens the same statements.
- S4, X1, X2: Does not apply.
