# Pending trade costs: a trade recorded before its brokerage note

Status: accepted, 2026-11-30 (amendment A274). Amends A228 (IO17 to IO19) and A227 (trade correction).

## 1. Intent

The broker publishes the note of a fixed-income ETF purchase (LFTB11, B5P211) a day or more after the trade; the note of a stock purchase (MUND11, IBOB11) is out the same day. The owner records the purchase on the trade day. The fees are unknown then. Today the trade is stored with fees zero and nothing records that the value is provisional: the correction depends on the owner's memory. The bank-line review of A273 catches a difference only when the owner imports the bank statement, which the owner does not do (owner, 2026-11-30).

## 2. Goals, non-goals, anti-goals

| ID | Statement |
|---|---|
| G1 | A trade or a note is recorded with its costs marked "to confirm". The mark stays on the trade until its costs are set. |
| G2 | Overview, block Atenção, lists each note with costs to confirm until they are set. |
| G3 | The costs of a whole note are set in one step: one total of fees (and of withheld tax when the note holds a sale), split among the orders by the rule of the note. |
| G4 | The assistant never records a buy or a sell without asking for the costs: a proposal carries the fees or the mark (owner, 2026-11-30). |
| NG1 | Estimating the fees from the exchange's tariffs. |
| NG2 | Changing how a bank line matches a trade (A101, A273). |
| AG1 | A trade with provisional costs that no screen names. |
| AG2 | An assistant proposal that records a trade with fees zero because the model left the field out. |

## 3. Approaches

| Approach | Trade-off | Decision |
|---|---|---|
| Notice by age: every buy or sell with fees zero for more than N days | No input from the owner. Fires on trades whose fees are zero by fact; says nothing before day N. | Rejected (AG1 before N; false notices). |
| Mark and notice, estimate prefilled from B3 tariffs | Closer cost before the note. Adds a region extension point and a tariff table to maintain. | Rejected (NG1). |
| **Mark and notice** | The owner states the fact when recording. One flag on the trade, one item, one dialog. | **Chosen** (owner, 2026-11-30). |

## 4. Rules

### 4.1 The mark

| ID | Rule |
|---|---|
| TC1 | `ledger_trade.costs_pending boolean NOT NULL DEFAULT false`, with `CHECK (NOT costs_pending OR side IN ('buy', 'sell'))`. Existing trades take false. |
| TC2 | `TradeInput` (POST `/trades`, PUT `/trades/{id}`) and `BrokerageNoteInput` (POST `/brokerage-notes`) take `costs_pending`, boolean, default false. A buy or a sell stores it. Every trade of a note stores the note's value. Side `opening` or `write_off` with true is 422 `validation_failed`, field `costs_pending`. The fees and taxes given are stored as today; absent is zero. |
| TC3 | The `Trade` of a transaction returns `costs_pending` (always present) and `note_id` (present when the trade belongs to a note, A273 NM1). |
| TC4 | GET `/transactions` takes `costs_pending=true`: it keeps the transactions whose trade has the mark and that are not voided. |

### 4.2 Setting the costs of a note

| ID | Rule |
|---|---|
| TC5 | PUT `/trades/{id}/costs` (`setTradeCosts`, `x-book-role: write`) takes `TradeCostsInput`: `fees` (Money, required, zero or more) and `taxes` (Money, optional, zero or more). The group is every trade not voided with the `note_id` of trade `{id}`, or trade `{id}` alone when it has no note. |
| TC6 | `fees` is split over the gross of every order of the group and `taxes` over the gross of its sales, by `domain.Apportion`, in the cash currency of the group (A228 IO18, IO19). Taxes above zero on a group without a sale is 422 `validation_failed`, field `taxes`. An amount in another currency is 422 `validation_failed` on its field. |
| TC7 | Each trade of the group is corrected as its next version (A227), reason `costs of the brokerage note`. Side, quantity, unit price, date, settlement date, cash account, exchange rate, description and note are kept. A sale keeps the category of its current taxes posting; a sale without one takes the default taxes account. `costs_pending` becomes false. The whole group is one database transaction: all trades or none. A sale of the group does not block the correction of a buy of the group, since it is rebuilt after it; a sale outside the group still does (TC8). |
| TC8 | Response 200 `BrokerageNote` with the corrected transactions, buys first, then sales, each side in date of creation order. Trade `{id}` unknown, voided or not a trade: 404. A later sale of a holding of the group: 409 `later_sale_exists`, as a correction (A227 IC6). |

### 4.3 Screens

| ID | Rule |
|---|---|
| TC9 | The trade form (sides buy and sell), the note form and the trade correction form show the check box "Taxas a confirmar" / "Costs to confirm" under the fees row. The correction form opens with the stored value. Checked sends `costs_pending: true`. |
| TC10 | Overview, Atenção: one item per group (TC5) of GET `/transactions?costs_pending=true`, kind `trade_costs`, weight `normal`, ranked after the review item and before the balance differences, oldest group first. Title "Taxas a confirmar · LFTB11, B5P211" (the codes of the group's holdings, in order); line: the trade date. The end holds the button "Informar" / "Enter", which opens the dialog of TC11. |
| TC11 | Dialog "Custos da nota" / "Note costs": one line per order (code, side and quantity, gross end-aligned), the field "Taxas da nota" (fees) in the cash currency, and "IR retido" (taxes) only when the group holds a sale. Save sends TC5; on success the dialog closes and the item leaves the list. A problem shows under the field it names, else under the fields. |

### 4.4 Bank line of an investment order

| ID | Rule |
|---|---|
| TC16 | Amends A101 and A102 for a transaction with a trade, an investment income or a corporate action: a statement line equal to its cash confirms it unchanged, its date kept (the line's date is the settlement date); a line of another amount changes nothing. The resolution `match` is 422 `match_amount`; a bank change of a linked line takes review reason `changed` (as A273 NM6 for a note). The owner sets the costs (TC5), then matches. Issue #78. |

### 4.5 Assistant

| ID | Rule |
|---|---|
| TC12 | `record_investment` kind buy or sell, and `record_brokerage_note`, take `costs_pending` (boolean). Without `fees` and without `costs_pending` true the proposal is refused with an invalid argument on `fees`: "ask the user for the fees of the brokerage note; when the note is not out yet, set costs_pending true". A correction (`transaction_id`) follows the same rule. |
| TC13 | `record_investment` kind `costs` takes `transaction_id`, `fees` and optionally `taxes`, and proposes TC5 for the group of that trade. The preview names the trade date and the fees and taxes of the group, before and after. |
| TC14 | `search_transactions` takes `costs_pending` (boolean): TC4. |
| TC15 | The guide article `investment_operations` states TC9 to TC14 in the same change. |

## 5. Cross-cutting questions

| ID | Answer |
|---|---|
| R1 | Does not apply: no regional value; the split rule is A228 IO18, IO19 for every region. |
| R2 | Does not apply: the behavior is the same in every region. |
| R3 | Does not apply: no value set; `costs_pending` is a boolean. |
| R4 | Does not apply: no extension point. |
| R5 | Catalog keys with pt-BR and en: the check box (TC9), the item title and button (TC10), the dialog title, its fields and its order line (TC11). |
| R6 | The trade date of TC10 and TC11 through `formatDate`; amounts through `MoneyFigure` and `MoneyInput`. |
| C1 | Fees and taxes are integers of minor units of the cash currency (`money.Money`). |
| C2 | Sums hold one currency: the cash currency of the group. A note takes one cash account (A228 IO17); a single trade has one. |
| C3 | Cash in a foreign currency: the fees are in that currency and each trade keeps its stored exchange rate (foreign cash FC9). |
| C4 | The currency of the dialog is the currency of the cash posting of the group, from the record. Amounts go through `useMoneyFormat` components, so privacy mode hides them. |
| T1 | The trade date of the stored transaction; no "today" is read. |
| T2 | Does not apply: the settlement date is kept as stored. |
| B1 | Does not apply: no table; a column on `ledger_trade`, which holds `books_id`. |
| B2 | `setTradeCosts`: `write`. Test: a reader is 403; a member of another book is 404. GET `/transactions` keeps its role. |
| B3 | Does not apply: no setting. |
| D1 | The archive exports `ledger_trade` as a fact; the new column travels with the row; the archive version rises if the export test requires it. |
| D2 | New goose migration `00166_ledger_trade_costs_pending.sql`. |
| D3 | TC7: each trade gets a new version with its reason; the history keeps the earlier costs. |
| D4 | Does not apply: the owner types the costs; no bank, file or model value is written alone. |
| D5 | Does not apply: no diagnostic field. |
| S1 | New operation `setTradeCosts`: exposure `record_investment`. New parameter `costs_pending` on `listTransactions`: covered by `search_transactions`. No new `Problem.code`. |
| S2 | The item and the dialog show on a phone: the overview is in the phone scope; the item holds one line at 390 px, the dialog uses the Dialog family. |
| S3 | `investment_operations` (topic of `/transactions/new`) changes in the same commit as the screens (TC15). |
| S4 | Yes: TC12 to TC14. |
| X1 | S788 to S796 below. |
| X2 | Does not apply: R1, R2 and C2 to C3 add no regional or cross-currency behavior; C3 keeps the stored rate, which existing foreign cash tests cover. |

## 6. Scenarios

The investment fixture of the `internal/ledger` tests (`newInvestFixture`: brokerage XP and its cash, PETR4 defined; VALE3 defined by the test), trade date 2026-11-10.

| ID | Rules | Scenario |
|---|---|---|
| S788 | TC2, TC3, TC4 | POST `/trades` buy 100 PETR4 at 10.00, `costs_pending` true, no fees: 201, `trade.costs_pending` true, `trade.fees` 0.00. GET `/transactions?costs_pending=true` returns it; after a void it returns nothing. |
| S789 | TC2 | POST `/trades` side `opening` with `costs_pending` true: 422, field `costs_pending`. |
| S790 | TC2, TC5, TC6, TC7, TC8 | POST `/brokerage-notes` buy 100 PETR4 at 10.00 and buy 100 VALE3 at 30.00, `costs_pending` true: both trades carry it and one `note_id`. PUT `/trades/{PETR4 trade}/costs` fees 0.40: 200; PETR4 fees 0.10, cash −1000.10; VALE3 fees 0.30, cash −3000.30; both `costs_pending` false, version 2, reason `costs of the brokerage note`. GET `/transactions?costs_pending=true` returns nothing. |
| S791 | TC5 | A trade recorded alone, `costs_pending` true, beside a second trade of the same day: PUT `/trades/{id}/costs` fees 0.25 changes that trade only. |
| S792 | TC6 | The note of S790, PUT costs with taxes 1.00: 422, field `taxes`. |
| S793 | TC8, B2 | PUT costs on a voided trade: 404. A reader: 403. |
| S794 | TC7 | A note with a buy of 100 PETR4 at 10.00 and a sale of 40 PETR4 at 12.00, `costs_pending` true; PUT costs fees 0.88: 200, and every posting and the cost of each trade equal those of the same note recorded with fees 0.88. |
| S795 | TC16 | A buy of 10 PETR4 at 30.00 alone and a line of −300.03 two days later: review with the trade; `match` is 422 `match_amount`; the trade keeps −300.00 and its date (`TestTradeAloneOffByCents`). |
| S796 | TC16 | The line of −300.00 that confirmed that trade comes again at −300.07: review reason `changed`; the trade keeps −300.00 (`TestBankChangesTheLineOfATradeAlone`). |

## 7. Out of scope

- An action on the transaction page of a trade to set its costs; the Atenção item is the entry point.
