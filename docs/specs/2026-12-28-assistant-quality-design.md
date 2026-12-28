# Assistant: quality of the answers and cost of a turn

- Date: 2026-12-28
- Amends: assistant chat design (2026-10-23, §5.3, §8.1, §8.2), assistant inference design (2026-11-03, §8), grounding design (2026-11-17, A244)
- Owner, 2026-12-28: the assistant must be good and efficient in fact.

## 1. Problem

Source: the 14 conversations of the owner's book from 2026-12-04 to 2026-12-28 (35 turns), `assistant_proposal` and `assistant_usage`.

| # | Observed | Cause |
|---|---|---|
| 1 | Two transactions to correct produced six cards (12-12). In three conversations the second card of a transaction went stale or was left out of the answer. | `change_transaction` tells the model not to set a category, and no write takes the name of a new payee. |
| 2 | "refaça", 4 h 36 min after the proposals. The new proposals covered part of the first ones. | A proposal lives 15 minutes. The history gives the model the tool and the status of an earlier proposal, not its values, and the prompt has no rule for a repeated request. |
| 3 | An answer ended with two lines `[proposal <id> <tool>: awaiting_confirmation]`. | The model copies the lines the history adds to its earlier answers. |
| 4 | Five answers in a row repeated the same open difference of an account. | The prompt asks for the warning in every answer that states a figure of the account. |
| 5 | "uma foi um subway e outra foi no cinefy", with two uncategorized transactions in the book: the assistant searched for the names and refused. | No rule says that the member's word prevails over the text of the bank. |
| 6 | Five of 14 conversations open with the uncategorized transactions, and each one spends a model call to list them. | The turn-start reads hold accounts and schedules only. |
| 7 | "oi" and one more turn failed in under 1 s. The screen said "Sem resposta". | The adapter drops the reason of a refused request. The API answers 400 for a spend limit and for a malformed request alike. |
| 8 | A model call carries about 60,000 input tokens; the median turn takes 12.9 s. | The catalog of tools sits before a system prompt that changes every turn, with no cache breakpoint of its own, so each turn reads it at full price. |

## 2. Rules

### Proposals

- AQ1. `change_transaction` with action `correct` takes `category_id`, the category of a transaction with one source and one destination, whichever side holds it. One card corrects the description, the payee and the category of a transaction. `categorize_transactions` stays for one category given to several transactions.
- AQ2. `change_transaction` (`correct`) and `record_transaction` take `payee_name`, exclusive with `payee_id`. A payee of the book with that name, compared without case, is used. Otherwise the confirmation creates it. The preview states the name.
- AQ3. No tool description says that the user confirms. The chat prompt says it once; for an MCP client it was false.
- AQ4. A proposal whose preview has a basis lives 24 hours: a change of the data it depends on makes it stale (C7). A proposal without a basis, such as a new transaction, keeps 15 minutes: nothing detects that the bank delivered the same transaction meanwhile. A waiting proposal lives at least as long as the proposals it depends on. The deadline on screen names the weekday when it falls on another day.

### Answers

- AQ5. The lines the history adds (`[proposal …]`, `[view …]`) are removed from the text of an answer before it is stored.
- AQ11. The history line of a change that is still missing (pending, waiting, expired, stale, failed, blocked, rejected) holds its arguments, up to 600 characters.
- AQ6. The prompt holds these rules:
  - What the member says a transaction was is a fact, even when the text of the bank differs. When the member describes as many transactions as the book has open, each description belongs to one of them.
  - A repeated or refused request is answered with every change still missing, not with one of them.
  - A new transaction of a payee, a schedule or a description already in the book takes the payee and the category of the earlier ones.
  - The cards show the values of a change; the answer states what was assumed and what is missing, in at most three sentences.
  - The answer names no field, tool, status or ID of the tools.
- AQ7. The warning of an account is stated once in a conversation, in an answer that states its balance.

### Cost

- AQ8. The turn-start reads include the ten latest uncategorized transactions.
- AQ9. The Anthropic adapter puts a cache breakpoint of one hour on the last tool. In the 35 turns, 16 came within 5 minutes of the previous one and 25 within an hour.

### Failures

- AQ10. A refused request carries the message of the provider to the member who sent it. The log keeps the status and the type only: the message may repeat the request.

## 3. Cross-cutting questions

- R1 to R4: Do not apply: no regional value and no extension point.
- R5: AQ10 adds one text with its key in en and pt-BR; the message of the provider is shown as received.
- R6: The deadline of AQ4 is formatted with `Intl` in the language of the app.
- C1 to C4: Do not apply: no amount is stored, computed or shown.
- T1: AQ4 counts instants on the instance clock. T2: does not apply.
- B1: Does not apply: no table. B2: does not apply: no operation. B3: does not apply: no setting.
- D1, D2: Do not apply: no table and no schema change.
- D3: A payee created by AQ2 and a correction by AQ1 are the operations of the HTTP API, with their versions.
- D4: Every write still waits for the confirmation of the member.
- D5: Does not apply.
- S1: No operation. The inputs of two tools change (`internal/server/testdata/tools.json`).
- S2: The phone draws the same cards and the same failed turn.
- S3: Does not apply: no screen gains a command.
- S4: The rules are the assistant's.
- X1: S134 changes its interval (AQ4). X2: does not apply.

## 4. Tests

Each rule has a unit or HTTP test that fails without it. The effect of AQ6 and AQ7 on the answers of a model is measured only by the tests with the build tag `eval`, which the owner runs.
