# ADR 041: The preview of a write tool rehearses its call

- Status: accepted
- Date: 2026-12-01
- Amends: ADR 012 (proposals of write tools)

## Context

The assistant shows a write tool's preview as a proposal; the call runs after the user confirms. Each preview repeats part of the checks of its call by hand. On 2026-11-30 the assistant proposed a description change of two trades and of a reconciled transaction; each preview passed and each confirmation failed (A276). An audit of the write tools on 2026-12-01 found 32 more refusals the call raises and the preview does not: a book already in use for `set_base_currency`, a closed account for `record_transaction`, an amount due that differs for `settle_statement`, the last owner for `manage_book`, a duplicate budget for `manage_budget_or_goal`, among others.

## Decision

- R1. `tool.Rehearsed(t, rehearse)` marks a write tool whose preview also runs its call. After the preview succeeds, `Registry.Preview` calls `rehearse`, which builds the tool over a copy of the module's service bound to one database transaction, runs the call with the same arguments and rolls the transaction back. An error of the call is the preview's error, mapped as a call maps it.
- R2. The module's repository opens the transaction (`DryRun`). Each `InTx` inside it is a savepoint. Before the rollback, `SET CONSTRAINTS ALL IMMEDIATE` checks the deferred constraints, so a constraint checked at commit refuses the preview too.
- R3. A tool whose call writes outside that transaction is not rehearsed: another module's database, a file, an external service, a background job. Its preview keeps hand-written checks of each refusal its call raises, with the same code.
- R4. The rehearsal runs the call once more per preview. A preview locks the rows its call locks until the rollback.

## Consequences

- A confirmation fails only when the data changed between the preview and the confirmation.
- A new check in a call reaches the preview of a rehearsed tool with no change to the tool.

## Tools left out (R3)

The rehearsed tools are every write tool of the ledger, planning, classification and identity, but the ones below. Each tool below has a check method that runs the steps of its call before the first write; the preview calls it.

| Tool | Reason | Check |
|---|---|---|
| `record_fixed_income` | Its call defines a new contract in Market data before the ledger's transaction. | `CheckFixedIncome`: a dry run whose contracts define nothing; a new contract stops there. |
| `import_investment_file` | Its preview already runs the import with `DryRun` and rolls it back. | `app.InvestmentFile.DryRun` |
| `manage_rule` | Rehearsed; the categorizations and transfers it asks of the ledger are skipped. | `dryLedger` |
| `request_export` | The archive repository runs on its own pool. | the latest export is not pending |
| `save_contribution_plan` | Its call asks Market data for sentiment indexes. | `CheckContributionPlan` |
| `manage_instrument`, `set_payment_schedule`, `set_rate_steps`, `import_price_file` | Market data holds locks, feeds and hooks that a copy cannot share. | `CheckDeleteInstrument`, `CheckEditInstrument`, `CheckRequestHistory`, `CheckTerms`, `CheckPriceFile`; the database steps run in `DryRun` |
| `record_price_series` | Same module. | its preview records the prices with `dryRun` |
| `review_investment_movement` | Its call writes to the ledger. | `CheckConfirmMovement`, `CheckDismissMovement`, `CheckUndoMovement` |
| `import_statement_file` | Its call writes to the ledger. | `CheckImport` reads the file as the import does |
| `manage_imports` `map_account` | The module's repository runs on its pool. | `CheckMapAccount` stores the mapping in `DryRun` |
| `save_csv_profile` | Same module. | `CheckProfile` and the account of the book |

A refusal that the ledger raises inside a call of another module (`review_investment_movement`, `import_statement_file`) and the purchase of a new fixed income contract are met by the confirmation only.
