# Transaction details correction: the assistant's first proposal applies

Status: accepted, 2026-12-01 (amendment A276). Amends A227 (IC1) and the rule that refuses any change of a transaction with a reconciled posting.

## 1. Intent

On 2026-11-30 the owner asked the assistant why two trades of one brokerage note were both named "Compra de B5P211 e LFTB11". The assistant proposed `change_transaction` with a new description for each trade. The preview showed both proposals; the confirmation refused both with `investment_transaction`. The assistant then asked for the brokerage costs, because `record_investment` replaces the order whole and `get_transaction` did not return the stored order. A description change of a transaction with a reconciled posting failed the same way at confirmation, with `posting_reconciled`.

A description, a payee or a tag changes no posting. The balances, the positions, the costs and the reconciliation do not read them.

## 2. Rules

| ID | Rule | Reason |
|---|---|---|
| TD1 | A correction that keeps the date, the postings and the links of a transaction changes its description, payee and tags (`Transaction.KeepsEntries`, `CorrectDetails`). It applies to any transaction not voided: a trade, an income, a corporate action, an installment purchase and a transaction with a reconciled posting. The posting rows stay as they are, and a version keeps the previous transaction with the reason. | No posting changes, so no balance, cost or reconciliation changes. |
| TD2 | The preview of `change_transaction` refuses a correction that the confirmation refuses, with the same code. A change of the date, amount or accounts of a trade or an income is `investment_transaction`; the detail names `record_investment` with the `transaction_id` and the order of `get_transaction`. A corporate action names `void_transaction` and `record_corporate_action`. A change of the postings of a transaction with a reconciled posting is `posting_reconciled`; the detail names `reconcile_account` action `unlock` on the account from the transaction date. The preview of `void_transaction` refuses a transaction with a reconciled posting the same way. | The assistant receives the refusal in the same turn and shows no proposal that cannot apply. |
| TD3 | `get_transaction` returns `trade` (`kind`, `account_id`, `cash_account_id`, `quantity`, `unit_price`, `fees`, `taxes`, `costs_pending`, `settlement_date`, `exchange_rate`) and `income` (`income_type`, `account_id`, `cash_account_id`, `gross`, `withheld`, `category_id`, `withheld_category_id`, `exchange_rate`) under the names of `record_investment`. Each posting carries `reconciled` when its status is reconciled; `search_transactions` carries it too. | A correction through `record_investment` repeats the stored values instead of asking the owner or guessing them. |
| TD4 | The `description` of `record_brokerage_note` is set on every order of the note; an empty one names each order by its own instrument. | One description named both trades of a two-order note after both instruments. |
| TD5 | Amendment A281 (2026-12-28). A correction of a transaction with a reconciled posting that keeps the date, the links and every posting outside the categories replaces its category postings and sets its description, payee and tags (`Transaction.KeepsAccountSide`, `CorrectCategories`). The kept postings keep their rows and stay `reconciled`. The rules of a categorization apply to the parts: open categories in the currency of the transaction whose sum is the category total. A trade, an income and a corporate action stay under TD1. The preview of `change_transaction` accepts the same corrections. | S43 already lets a categorization change a reconciled transaction. The correction form sends the category with the payee, so one form refused what the category editor accepts, and the owner unlocked and reconciled each account to edit synced transactions. |

## 3. Scenarios

- S797 (TD1): a buy of MXRF11 and an expense of 120.00 reconciled on 2026-10-31 each take the description "Renamed" through `change_transaction`: version 2, the same postings, the reconciled posting still reconciled.
- S798 (TD2): a new date of that buy is refused at preview with `investment_transaction` naming `record_investment`; a new amount of the reconciled expense and its void are refused at preview with `posting_reconciled` naming `reconcile_account`.
- S799 (TD3): `get_transaction` of a buy of 150 MXRF11 at 10.05 with fees 4.90 on 2026-10-05 returns `trade` with settlement date 2026-10-07; the reconciled expense returns `reconciled` on its checking posting only.
- S819 (TD5): the expense of 120.00 reconciled on 2026-10-31 takes, in one correction, a payee, a tag, a description and the categories Restaurant 70.00 and Transport 50.00: version 2, the checking posting keeps its row and stays reconciled, the account stays reconciled at 2026-10-31.
- S820 (TD5): a correction of that expense that also changes its date, its amount or its account is refused whole with `posting_reconciled`; the transaction stays at version 1.
- S821 (TD1, TD5): the postings are compared in any order. A reconciled transfer takes a new description when the correction lists its source first and the stored transaction lists its destination first.

## 4. Cross-cutting questions

| ID | Answer |
|---|---|
| R1 to R6 | Do not apply: no regional value, no value set, no extension point, no catalog key, no screen text. |
| C1 to C4 | Do not apply: no amount is computed; `trade` and `income` return stored amounts in their currency. |
| T1, T2 | Do not apply: no date is computed; `settlement_date` is the stored settlement of the cash posting. |
| B1 to B3 | Do not apply: no table, operation or setting. `PUT /transactions/{id}` keeps its role `write`. |
| D1, D2 | Do not apply: no table, no migration. |
| D3 | Each correction stores a version with its reason (TD1). |
| D4, D5 | Do not apply. |
| Surfaces | The assistant tools `change_transaction`, `void_transaction`, `get_transaction`, `search_transactions`, `record_brokerage_note`, and `PUT /transactions/{id}`, which shares `CorrectTransaction`. |
| Amendment A281 | TD5 changes no answer above, except R5: the text of `problem.posting_reconciled` names what stays locked, in en and pt-BR. |
| Tests | `TestCorrectCategoriesOfReconciledTransaction`, `TestChangeTransactionCategoryOfReconciled` (S819), `TestCorrectReconciledTransactionRefused` (S820), `TestCorrectDetailsOfReconciledTransfer` (S821) in `internal/ledger/reconciled_correction_test.go`. `TestChangeTransactionCorrectsDetailsOfAnyTransaction` (S797), `TestChangeTransactionRefusedAtPreview` (S798), `TestGetTransactionShowsOrderAndReconciled` (S799) in `internal/ledger/change_tool_test.go`. |
