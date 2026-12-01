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

| Tool | Reason |
|---|---|
| `record_fixed_income` | Its call defines the contract in Market data before the ledger's transaction. |
| `import_investment_file` | Its preview already runs the import with `DryRun` and rolls it back (`app.InvestmentFile`). |
