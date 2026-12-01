# Filters of transactions on a phone

Below 600 px the filters of `/transactions` opened the query builder of the Slotted `FilterBar` in a bottom drawer: a match-all or match-any switch, rules and groups, and per rule a field, an operator and a multi-select of values. A touch on a value opened the keyboard over half of the screen, the multi-select grew a line with each value, and the page drew one chip per filter under the search. The API takes one `account_id` (an account or a category), one `payee_id`, one `tag` and an amount range, joined by AND (`model/search.ts`); "any", groups and a second value of a set reached nothing. On a phone the filters are a sheet of four rows; from 600 px the filter bar stays as it is.

Approved mock: `docs/superpowers/mocks/2026-12-01-phone-filters-design/` (concept A, owner, 2026-12-01). Issue: #80.

## Rules

| ID | Rule |
|---|---|
| PFL1 | Below 600 px (`compactQuery`) the page draws, in place of the `FilterBar`, a row of the search field and a Filters button. The search writes `q` 320 ms after the last keystroke, as the bar did. The page draws no chip. |
| PFL2 | The Filters button reads `Filtros` with no filter on, and `Filtros (N)` in the accent tone with N filters on. N counts `account_id`, `payee_id`, `tag`, and the amount once when `amount_min` or `amount_max` is set. `q`, the period and the queue tab are not filters of the sheet. |
| PFL3 | The button opens the filter sheet: a bottom `Drawer`, `size="content"`, with `DrawerResizer`. Its header holds the title and, with N above zero, Clear; its body four rows: Account or category, Payee, Tag, Amount; its footer Show transactions at the full width, which closes the sheet. Clear removes the four filters and keeps `q`, the period and the queue. |
| PFL4 | A row is 56 px tall: the name at the start, the value at the end, a chevron. With no value the row reads the muted word of its kind (All, Any); with a value it reads the value in the text colour and medium weight, cut with an ellipsis when longer than the row. Every text of the row stays on one line. |
| PFL5 | Account or category is one row because both write `account_id`. Its value is the account's name or the category's name. |
| PFL6 | A row other than Amount opens its list: a second `Drawer`, `size="full"`, over the sheet. The header holds the way back (an icon button before the title) and the title; the body a search field above the options. The search takes no focus when the list opens, so the keyboard opens only when the reader touches it. |
| PFL7 | The first option of a list is "all" (All accounts and categories, All payees, All tags) and removes the filter. A touch on an option writes it to the URL, closes the list and leaves the sheet open. The chosen option carries a check at the end and the medium weight. Options are a `radiogroup` of `radio` buttons, 48 px tall. |
| PFL8 | The list of Account or category groups the open balance accounts of `TransactionFilters` by kind, in this order: Accounts (`checking`, `savings`, `cash`, `benefit`, `reserve`), Cards (`credit_card`), Investments (`brokerage`), Other (every other kind); then Categories: every category that is neither archived nor the uncategorized account. A category writes its name and, at the end in the muted colour, the name of its parent. Each group sorts by name with the locale's collator and is left out when empty. |
| PFL9 | The search ignores case and accents and keeps the options whose name, or whose parent name for a category, holds the typed text. With no option left, the list reads "Nenhum … com “text”." and offers Clear search. |
| PFL10 | While the accounts, the payees or the tags load, their list draws seven placeholder rows; when the read fails, it reads the failure and offers Try again, which refetches. |
| PFL11 | Amount opens a `Drawer`, `size="content"`, over the sheet: From and To as `MoneyInput` (`size="field"`, `sign="neutral"`) in the base currency, side by side; the footer holds Remove and Apply amount. Zero is no bound. Apply writes `amount_min` and `amount_max` and closes the drawer; Remove clears both and closes it. With To below From, To shows "Menor que o valor inicial" and Apply is disabled. |
| PFL12 | The Amount row reads "R$ 50,00 a R$ 1.200,00" with both bounds, "A partir de R$ 50,00" with From only, "Até R$ 1.200,00" with To only, and one amount when both are equal, written through `useMoneyFormat()`. |
| PFL13 | Each text of a row and of an option is trimmed to its capitals (`text-box: trim-both cap alphabetic`, padding `(1lh - 1cap) / 2`, inside `@supports`), so the capitals sit on the centre of the chevron and the check in each typeface of the app: within 0.5 px against a mark and 1 px against a text (`tmp/alignment-defects.md`, cases 1 and 4). Measured on the mock before: Nunito 1.16 px and Source Sans 3 0.86 px off the chevron; after: at most 0.01 px in the six typefaces. The currency mark of an amount field is the `TextField`'s start slot, 0.69 px at most from the typed amount, within the 1 px of two texts. |
| PFL14 | Every 600 px and wider screen keeps the `FilterBar` and its builder. |

## Cross-cutting questions

- R1 to R4: Does not apply: no regional value. The account kinds of PFL8 are the API's; an unknown kind falls into Other.
- R5: New keys of `transactions.filters.*` in pt-BR and en (plan, Contract).
- R6: The amounts of PFL12 go through `useMoneyFormat()`; no date is written.
- C1: The bounds are integers of minor units of the base currency, as `amount_min` and `amount_max` already are.
- C2, C3: Does not apply: the sheet adds no amount and reads the bounds in the base currency, as the filter bar did.
- C4: The base currency comes from settings; the bounds are written through `useMoneyFormat()`, so privacy mode masks them.
- T1, T2: Does not apply: no date.
- B1 to B3, D1 to D5: Does not apply: no table, operation, setting or data written.
- S1: Does not apply: no operation.
- S2: `/transactions` is a phone route of kind Record work (mobile.md M1); this spec is its phone form of the filters.
- S3: The guide article `transactions_and_postings.md` states the phone sheet in the same commit as the screen.
- S4, X1, X2: Does not apply.
