# Assistant: replacement of a proposal

- Date: 2026-12-04
- Amends: assistant inference design (spec 2026-11-03, §4.1, the chat metadata of a write call)
- Owner, 2026-12-04: a proposal the assistant corrects stays on screen, open and marked; improve the proposals so the assistant works better.

## 1. Problem

Reported on 2026-12-04, conversation answer `b4a9896c`: one answer holds four pending `record_transaction` proposals. The first two carry a wrong category; the last two repeat their account, amount and date with the right one. The answer text asks the member to reject the first two. The sheet marks every pending proposal that is not destructive (`defaultMarks`, `web/src/features/assistant/proposal/sheet-model.ts`), so one confirmation records R$ 6,00 and R$ 6,33 twice.

Cause: the model has no way to close a proposal it created. `DiscardProposals` runs only when a turn fails (`internal/assistant/app/turn_outcome.go`). The same defect occurs across turns: a member who answers "wrong category" gets a new proposal while the earlier one stays open in the earlier answer.

## 2. Approaches

| Approach | Fails at |
|---|---|
| A prompt rule against proposing twice | the model of the report noticed the error and had no call that closes a proposal |
| Proposals of a turn published only at the end of the answer, from a final list the model sends | changes the call flow of every write tool and the contract with the model for one defect |
| `proposal.replaces` names the proposal a call corrects; the server closes it in the same write and refuses a repeated transaction without it | covers corrections and repetitions only; a proposal withdrawn without a successor is still rejected by the member |

Choice: the third (owner, 2026-12-04). Evidence that would overturn it: a correction the model needs to make with a tool other than the one of the corrected proposal.

## 3. Rules

### Replacement

- PR1. The chat metadata `proposal` of a write call takes `replaces`: the proposal_id of a proposal of the same conversation. The schema (`proposalProperty`, `internal/assistant/llmapi/chatset.go`) declares it as a string of the pattern of a proposal ID.
- PR2. The replaced proposal must be of the same tool, be `pending` or `waiting`, not be expired and carry no `undoes`. Otherwise the call fails with the tool error `proposal.replaces` and stores nothing. The message names the condition that failed.
- PR3. The new proposal is validated and previewed as any other. The insert of the new proposal, the closing of the replaced one and the update of PR5 run in one database transaction. A replaced proposal that a member decided in the meantime makes the transaction fail with the tool error `proposal.replaces` "was already decided"; nothing is stored.
- PR4. The replaced proposal is closed by turn:
  - created in the same turn: status `discarded`, and it leaves the turn's list of proposals. It is never attached to the answer, so neither the screen nor the history shows it.
  - created in an earlier turn: status `replaced`, `decided_at` now and `replaced_by` the new proposal. Its card in the earlier answer shows the state "Replaced" ("Substituída").
- PR5. Every `waiting` proposal of the conversation whose `refs` name the replaced proposal names the new one instead, with the same result pointer. The tools are equal (PR2), so the pointer stays valid.
- PR6. The history line of a replaced proposal is `[proposal <id> <tool>: replaced by <new id>]`.

### Repeated transaction

- PR7. A `record_transaction` call fails with the tool error `proposal.replaces` when an open or executed proposal of the conversation repeats it: tool `record_transaction`, same `from_account_id`, same `date` and the same amount. Open means `pending` or `waiting` and not expired. The proposal named in `replaces` is not compared. A `from_account_id` mapped in `refs` is not compared.
- PR8. Amounts compare as exact decimal values: `6`, `6.0` and `6.00` are equal. No `float64`.
- PR9. The message of PR7 names the repeated proposal and its status. For an open one, it says to set `proposal.replaces` to that ID to correct it. For both, it says to set `proposal.distinct` true when the call records a second transaction.
- PR10. `proposal.distinct` is a boolean of the chat metadata. When true, PR7 does not apply to the call.

### Instructions to the model

- PR11. The section Changes of the chat prompt (`internal/assistant/app/guide.tmpl`) gains two lines:
  - "To correct a proposal of this conversation that is still pending or waiting, call the same tool with the corrected arguments and proposal.replaces set to its proposal_id. Never ask the user to reject a proposal, and never mention a proposal you replaced in this turn."
  - "When record_transaction records a second transaction with the account, date and amount of another proposal, set proposal.distinct true."

### Screen

- PR12. The web adds the status `replaced` to the labels of a decided proposal (`assistant.proposal.status.replaced`). A `replaced` proposal is not open: `sheetModel` places it in the results, and it has no confirm control.
- PR13. A card already on screen when a later answer replaces it shows `replaced` once that answer arrives, without a reload.

## 4. Cross-cutting questions

- R1: No regional value.
- R2: Does not apply: no regional value.
- R3: Does not apply: `replaced` joins the closed set of proposal statuses, a check of `assistant_proposal` and an enum of `AssistantProposal.status`.
- R4: Does not apply: no extension point.
- R5: `assistant.proposal.status.replaced`, en "Replaced", pt-BR "Substituída".
- R6: Does not apply: no new number or date on screen.
- C1: PR8 compares the decimal strings of the arguments as exact decimals; nothing is stored.
- C2: PR7 compares amounts of one `from_account_id`, so of one currency; no sum.
- C3: Does not apply: no amount is shown.
- C4: Does not apply: no amount is shown.
- T1: PR7 compares the calendar dates of the arguments as given; no "today".
- T2: Does not apply: no business days.
- B1: No new table. `assistant_proposal` gains the column `replaced_by`; the table already holds `books_id` and every query filters by it.
- B2: Does not apply: no new operation.
- B3: Does not apply: no setting.
- D1: Does not apply: `assistant_proposal` is left out of the export (`internal/reporting/export_test.go`).
- D2: One goose migration: the status check gains `replaced`; the column `replaced_by uuid REFERENCES assistant_proposal (id) ON DELETE CASCADE`, as `undoes` in migration 00136.
- D3: Does not apply: a proposal is not a recorded fact; a replaced proposal is never executed.
- D4: The model's write still waits for the member's confirmation; PR7 refuses a repeated transaction before the member sees it.
- D5: The proposal log adds the decisions `replaced` and `discarded`, with no amount, name or description.
- S1: No operation. `AssistantProposal.status` in `internal/assistant/openapi.yaml` gains `replaced`.
- S2: The phone draws the same proposal cards; the new state takes the label of PR12.
- S3: The guide article `getting_started` gains one sentence: a proposal the assistant corrects shows as replaced and can no longer be confirmed.
- S4: The feature is the assistant's metadata (PR1, PR10), its history line (PR6) and its prompt (PR11).
- X1: S802 replacement in the same turn (PR4, first case); S803 replacement across turns, with the history line and the card state (PR4, PR6, PR13); S804 a repeated `record_transaction` is refused, and accepted with `distinct` (PR7, PR10). Each is a test through `internal/apitest` with the scripted `llmtest` provider.
- X2: Does not apply: R1, R2, C2 and C3 add no region or currency rule.

## 5. Tests

| Rule | Test |
|---|---|
| PR2 | each refused condition: another conversation, another tool, decided, expired, an undo |
| PR3 | a member's confirmation between the check and the write: the call fails and nothing is stored |
| PR4, S802 | the replaced proposal of the same turn is `discarded`, not attached, absent from the answer and from the history |
| PR4, PR6, S803 | the replaced proposal of an earlier turn is `replaced` with `replaced_by`; its history line |
| PR5 | a waiting dependent of the replaced proposal promotes after the new one executes |
| PR7, PR8, PR9, S804 | refusal against an open and an executed proposal; `6` equals `6.00`; the message names the proposal |
| PR10 | `distinct` true accepts the repeated call |
| PR11 | prompt test of the section Changes |
| PR12, PR13 | `sheetModel` places `replaced` in the results; the label; the earlier card updates when the later answer arrives |

## 6. Left to the builder

- The query that rewrites `refs` (PR5) and the repository method of the transaction of PR3.
- The scenario IDs: S802 to S804 are the next free ones on 2026-12-04; a later scenario added by another change moves them.
