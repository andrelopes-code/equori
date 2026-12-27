# Assistant: entries with several lines and entries of another month

- Date: 2026-12-27
- Amendment: A279. Amends the record and change tools of `docs/specs/2026-10-23-assistant-chat-design.md`.
- Owner, 2026-12-27: the assistant performs an adjustment such as vacation pay received in December that belongs to January, and the other entries of the kind Advanced of New transaction.

## 1. Problem

The kind Advanced of New transaction records any number of postings on any accounts. The assistant covers part of it:

- `record_transaction` takes one origin. A purchase paid by two accounts, or by an account and a loan, has two.
- `change_transaction` divides no recorded transaction, and the article `transactions_and_postings` states that it does.
- The card of a proposal shows the name of each destination without its amount, and no direction. The two entries that move income to another month read the same.
- No article states how income or an expense moves to another month, so the assistant does not propose it.

## 2. Rules

- AE1. `record_transaction` takes `sources`, a list of `from_account_id` and `amount`, in place of `from_account_id`. The amounts of `sources` add up to `amount`. `sources` goes with `to_account_id` or with `splits`.
- AE2. `sources` is refused with `installments`, `original_amount`, `to_amount` or `fee`, and on an account or a destination in a currency other than the base currency: `invalid_arguments` on `sources`.
- AE3. `change_transaction` with action `correct` takes `splits`, a list of `to_account_id` and `amount`. It replaces every destination of a transaction with one origin. The amounts add up to `amount`, or to the present amount when `amount` is absent. The origin and its link to a bank record stay. `splits` is refused with `to_account_id`, on a transaction with several origins, on an installment purchase and on an account in a currency other than the base currency.
- AE4. A preview holds `lines` when the names of its fields do not state the effect: more than two postings, an equity account, two categories, an income that decreases or an expense that decreases. A line holds the name of the account, its class and an amount, positive when the balance of that class grows: more income, more expense, more money, more debt, more held in equity.
- AE5. The card of a proposal and the receipt draw `lines` under the transaction, in place of the account and category fields.
- AE6. The article `transactions_and_postings` states the entries with several lines and the two entries that move income or an expense to another month. The prompt names the article for them (patterns).
- AE7. `TestToolCatalogQuality` keeps its ceiling of 100,000 bytes (G12). The descriptions of the two tools lose the facts they state twice, which makes room for AE1 and AE3.

The assistant never moves income to another month on its own: the member states that the money belongs to another month.

## 3. Out of scope

- An action of a transaction that writes the two entries of another month in one step.
- `change_transaction` with several origins: the transaction is voided and recorded again.
- The equity account in the form New account. The assistant creates it with `manage_accounts_and_payees`.

## 4. Cross-cutting questions

- R1: No regional value. The article names vacation pay and an advance without a rule of a country.
- R2: Does not apply: no regional value.
- R3: Does not apply: `class` of a line is the closed set of account classes.
- R4: Does not apply: no extension point.
- R5: The caption of the lines, `assistant.body.items.lines`, in pt-BR and en.
- R6: The amounts of the lines go through `useValueText`, which formats by the active tag.
- C1: No stored amount is new. The amounts of `sources` and `splits` are parsed to minor units.
- C2: AE1 and AE3 add amounts of the base currency alone.
- C3: AE2 and AE3 refuse another currency.
- C4: The currency of a line comes from the posting; `useValueText` hides it in privacy mode.
- T1: The dates given by the member. No date is computed.
- T2: Does not apply: no business day.
- B1: No table.
- B2: No operation. The tools keep the effect `write`.
- B3: Does not apply: no setting.
- D1: No table.
- D2: No schema change.
- D3: `correct` writes a version with its reason, as before.
- D4: The member confirms each proposal.
- D5: Does not apply: no field in the diagnostic file.
- S1: No operation. `AssistantPreview` gains `lines`.
- S2: The phone draws the same card and receipt.
- S3: `transactions_and_postings`.
- S4: AE1, AE3 and AE6.
- X1: S812 to S814.
- X2: `TestRecordTransactionSourcesRefused` holds an account in USD in a book in BRL.
