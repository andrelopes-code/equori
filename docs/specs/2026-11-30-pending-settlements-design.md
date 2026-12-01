# Pending settlements: the balance at the institution first

Status: accepted, 2026-11-30 (amendment A275). Amends A228 (IO7).

## 1. Intent

A trade on the B3 debits its cash on the settlement date, not on the trade date. On 2026-11-30 the owner bought two notes paid from Banco Inter: the institution shows 1155.40 until the settlement, and the account page of equori shows 19.52 as "Saldo", the booked balance, with the settled balance in its note. The figure the owner compares with the bank is the settled one (owner, 2026-11-30).

The B3 settles a fixed-income ETF one business day after the trade ([B3, ETF de Renda Fixa](https://b3.com.br/pt_br/produtos-e-servicos/negociacao/renda-fixa/etf-de-renda-fixa.htm): "D+1"). IO7 gives every instrument of `BVMF` two business days, so the note of LFTB11 and B5P211 of 2026-11-30 settles on 2026-12-02 instead of 2026-12-01. A228 NG1 of the brokerage note matching spec (2026-11-28) recorded the gap.

## 2. Goals, non-goals, anti-goals

| ID | Statement |
|---|---|
| G1 | The figure "Saldo" of the account page is the settled balance of today. |
| G2 | On the account page, its chart, each row of the Accounts list and the balances the assistant reads, when a posting of the account settles after today, the figure's note states the balance after the settlements, and a button beside the figure opens the list of pending settlements: each settlement date with the balance after it, and the transactions that settle on it. |
| G3 | A trade of a fixed-income ETF on the B3 settles one business day after the trade date. |
| NG1 | The basis control of the Accounts list and its totals: the totals stay on `booked`, which values positions and other currencies (VB2, VB4). |
| NG2 | Settlement cycles of other subtypes or exchanges (A228 NG7). |
| NG3 | Correcting the settlement date of trades recorded before this change. A trade recorded with the old cycle is corrected through its own edit. |
| AG1 | A figure named "Saldo" that differs from the institution's balance with no settlement named. |

## 3. Approaches

| Approach | Trade-off | Decision |
|---|---|---|
| Keep "Saldo" booked, name the settled balance in the note | No change to the figure. The figure the owner compares with the bank stays in small text. | Rejected (G1). |
| List the pending settlements from `GET /transactions` of the last 30 days, filtered in the browser | No API change. A page of 50 transactions can hold none of the pending ones on a busy account. | Rejected. |
| **Filter `unsettled_on` on `GET /transactions`, popover beside the figure** | One filter on an existing operation; the page reads exactly the postings that separate the two balances. | **Chosen** (owner, 2026-11-30). |

## 4. Rules

| ID | Rule |
|---|---|
| PS1 | `SettlementCycle(mic, subtype, date)` in `marketdata/region_defaults.go`: `BVMF` with subtype `fixed_income_etf` settles in 1 business day of `br_banking`, for any trade date; any other subtype of `BVMF` keeps IO7. Amends IO7. |
| PS2 | `GET /transactions` takes `unsettled_on` (date). It keeps the transactions with a posting not voided whose posting date is on or before that date and whose `settled_on` is after it. With `account_id`, the posting is on the account or a descendant (A76). The sum of those postings on an account is its booked balance minus its settled balance at that date. |
| PS3 | The figure "Saldo" of the account page is `GET /accounts/{id}/balance` with `basis=settled` at today. Its note is "Tudo o que foi registrado até hoje" when no posting of the account is pending, else "{amount} após liquidar" with the booked balance. |
| PS4 | When a posting of the account or of a sub-account is pending (PS2 at today with `account_id`), the figure draws a button "A liquidar" that opens the popover "Liquidações pendentes". The popover lists one group per settlement date, in date order: the date, the balance after that date (the settled balance plus the pending postings up to that date), then one row per posting with the title of its transaction (`transactionTitle`) and its amount. The postings are those of the account and its sub-accounts, the accounts its balance sums (A76). |
| PS5 | The popover reads one page of 200 transactions. When the page has a next cursor, the last line says that more settlements exist and the balances stop at the last listed date. |
| PS6 | When the Accounts list shows today, the row of an account without sub-accounts that holds a pending posting (PS2 at today, one request without `account_id` for the whole list) reads the settled balance of the account in place of its amount and the note "{amount} após liquidar" under it. From 600 px the note is the trigger of the popover of PS4 (`Button inline`) on a line of its own under the trend and the amount, inside the 15rem of the balance column; no button is added to the row. On a phone the whole row is a link, so the note is text and the popover stays on the account page. A parent row keeps its amount, which values its positions (VB2). The totals of the groups and of the screen do not change (owner, 2026-12-01). |
| PS7 | Where a figure states the balance at the institution, its line states it too. The chart of the account page reads `GET /reports/balances` with `basis=settled`; its projection keeps `GET /accounts/{id}/projection` (booked) and adds back each pending settlement of PS2 until its settlement date, so the line drops on the day the bank debits. The trend of a row of PS6 reads the settled series. |
| PS8 | `get_balances` on the basis booked gives `settled`, the settled balance, to an account whose settled balance differs from its booked one, so the assistant states the balance in the account and the balance after the settlement. |

## 5. Cross-cutting questions

| ID | Answer |
|---|---|
| R1 | The settlement cycle varies by exchange and subtype: case of `SettlementCycle` in `marketdata/region_defaults.go` (PS1). |
| R2 | An exchange without a cycle settles on the trade date (IO7); no posting is pending and the figure reads as today with the settled balance equal to the booked one. |
| R3 | Does not apply: no value set is added. |
| R4 | Does not apply: `SettlementCycle` exists; its row in `docs/contributing/regions.md` gains the subtype. |
| R5 | `account.figure.afterSettlement`, `account.pending.title`, `account.pending.open`, `account.pending.balanceAfter`, `account.pending.more`, in pt-BR and en. |
| R6 | The settlement dates go through `formatDayMonth` and the amounts through `useMoneyFormat()`. |
| C1 | Does not apply: no amount is stored; the balances after each date are sums of minor units of the account's currency. |
| C2 | Every sum holds the postings of one account, in its currency. |
| C3 | The popover writes the account's currency; the base currency does not enter. |
| C4 | The currency comes from the posting and the balance; every amount goes through `useMoneyFormat()`. |
| T1 | "Today" is `useToday()`, the book's date. |
| T2 | PS1 counts business days of `br_banking` through `marketdata.Adjust`. |
| B1 | Does not apply: no table. |
| B2 | No new operation; `listTransactions` keeps `read`. |
| B3 | Does not apply: no setting. |
| D1 | Does not apply: no table. |
| D2 | Does not apply: no schema change. |
| D3 | Does not apply: no recorded fact changes; a trade recorded after the change takes the new date when its settlement date is empty. |
| D4 | Does not apply: no import. |
| D5 | Does not apply. |
| S1 | `unsettled_on` is a parameter of `listTransactions`, an operation already listed in `tool_exposure_test.go`; no `Problem.code`. |
| S2 | The account page is drawn on a phone; the popover opens from the same button. |
| S3 | `accounts_and_categories.md` states the figure and the popover; `investment_operations.md` states the cycle of a fixed-income ETF. |
| S4 | `get_balances` with `basis` already gives the assistant both balances; no tool changes. |
| X1 | No scenario of `docs/domain/06-scenarios.md`. PS2 has a test through `internal/apitest`. |
| X2 | `TestSettlementCycle` covers an exchange without a cycle (`XNAS`). |

## 6. Where each balance appears

The balance at the institution answers "how much is in the account"; the booked balance answers "how much is left to spend", since a trade already committed the cash.

| Surface | Balance | Rule |
|---|---|---|
| Account page: figure Balance, its chart and the list of PS4 | settled first, then after the settlements | PS3, PS4, PS7 |
| Accounts list: row of an account without sub-accounts at today | settled first, then after the settlements | PS6, PS7 |
| Accounts list: totals, parent rows, other dates | booked (values positions) | NG1 |
| Account choice and payer balance of the transaction forms (expense, trade, note, fixed income, income) | booked: what can be spent | unchanged |
| Overview: balance of the month, end of month, lowest forecast; agenda; "In 30 days" | booked plus schedules: what can be spent | unchanged |
| Ledger of the account, column "Balance after" | booked: the balance after each booked transaction | unchanged |
| Close account, debt calculator | booked | unchanged |
| Assistant, `get_balances` | booked with `settled` when they differ | PS8 |
