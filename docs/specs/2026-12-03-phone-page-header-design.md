# Page headers on a phone

Below 600 px of its own width, Slotted 0.1.0-beta.46 draws the page header in its narrow form (Slotted #243, #245):
- the visual, the title and the actions share one row;
- the heading and the subheading keep one line each;
- the marks are not drawn;
- what waits on the record is a `PageHeaderNotice` under the row.

The family decides the layout. The app decides the content of each slot, as the family's "Narrow containers" section asks. On 2026-12-01 the owner approved concept A of the mock at `.claude/progress/phone-header-mock/` (round 5). The priority order is identity, then what waits, then actions.

## Rules

| ID | Rule |
|---|---|
| PH1 | A record's visual on a phone is the `md` mark (36 px). A card's mark keeps the room of its badge (`room`), 26 % of its side past its box, so the badge never covers the title. |
| PH2 | On a phone the title row carries no labelled button. Each labelled action of the page header moves into the header's menu (⋯). The help moves there as "Ajuda sobre esta tela" on the card and the statement pages. Steps to a neighbouring record (`ButtonGroup` of two `IconButton`s) stay on the row. |
| PH3 | A closed account or card is a `PageHeaderNotice` in the secondary tone: "Encerrada em {date}" or "Encerrado em {date}", with the value "Reabrir". The notice opens the reopen dialog. |
| PH4 | A statement that is `closed`, `partially_paid` or `overdue` with an unpaid amount above zero is a notice. Its label is the status word, its value the unpaid amount, and it opens the payment. The tone is danger when the statement is overdue and warning otherwise. |
| PH5 | The subheading keeps one line at 320 px through a shorter wording, not through truncation. An account shows its kind, institution and final digits. A card shows its institution and its final digits, or "{n} cartões" for two or more plastic cards. A statement shows "Fecha {dd/mm} · vence {dd/mm}". The heading of a statement is "Fatura {mmm/aaaa}". |
| PH6 | No mark carries information that the phone loses. A normal state (a kind, "Aberta", "Conferida") stays silent. A voided transaction writes "Anulada" in the danger tone under its amount. A pending posting names its state in the postings list. The open difference of a reconciliation is not a notice: the reconciliation tab is not served below 600 px (ADR 027), and the account's figures state the difference. |

Desks keep their header. Each rule reads `compactQuery`, the same switch as the phone routes.

## Cross-cutting questions

- R5: New keys `account.notice.closed`, `account.notice.reopen`, `card.notice.closed` and `statement.titleShort`, in pt-BR and en.
- R6: Dates go through `formatDate` and `formatDayMonthNumeric`, and the month through `formatMonthSlashYear`.
- C4: The notice amount goes through `useMoneyFormat()`, which applies privacy mode.
- R1 to R4, C1 to C3, T1, T2: Do not apply.
- B1 to B3, D1 to D5, S1: Do not apply: no table, operation, setting or written data.
- S2: Phone routes `/accounts/$id`, `/cards/$accountId`, `/cards/$accountId/statements/$statementId` and `/transactions/$id`.
- S3: The guide articles `accounts_and_categories` and `credit_cards_and_statements` state where the commands and the notices are on a phone.
- S4, X1, X2: Do not apply.

## Tests

- `statement-commands.test.ts`: the commands of each statement state.
- `statement-header-phone.test.tsx`: PH2 and PH4.
- `account-header-phone.test.tsx`: PH2 and PH3.
- Measured at 320 and 390 px with a coarse pointer against the demo book on 2026-12-03, on the account, card, statement and transaction pages:
  - one title row of 48 px;
  - no subheading cut;
  - no horizontal overflow;
  - at 320 px the account heading gets 202 px, the card heading 193 px and the statement heading 160 px, none of them truncated.
