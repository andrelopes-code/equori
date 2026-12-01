# Accounts as a money map on a phone

Below the wide page the balance sheet drew every account as a list item of three lines: the kind and the institution, "Conferida em" or "Nunca conferida" on nearly every row, the yield beside the amount, the institution's logo again on each sub-account under rails, and a share bar under each group's title. The name was cut while the secondary data stood whole. The groups now read as a map of where the money is, each account drawn by what it is.

Approved direction: concept D "Mapa do dinheiro", mock archived in `docs/superpowers/mocks/2026-12-01-phone-accounts-design/` (owner, 2026-12-01: "pode prosseguir"). The wide page keeps its tables.

## Rules

| ID | Rule |
|---|---|
| PA1 | Each group is a head and one panel whose rows share three columns (`subgrid`): the mark, the words, the figures. The amount and the graphic under it end on one vertical line; every graphic is 6rem wide, the least width of the Slotted sparkline. |
| PA2 | A group by type has its colour: available `--equori-slot-5`, reserves `slot-3`, property `slot-2`, cards `slot-1`, loans `slot-4`. The head writes the name in uppercase, its share and its total, and draws the share to scale in that colour. Another grouping takes the accent. |
| PA3 | A top-level account shows its mark; a credit card shows the plastic itself (`AccountMark plastic`), so a card is told from any other account in every grouping and order. |
| PA4 | A sub-account stands on a rail under its parent, its node in its own colour. The parent writes how many sub-accounts or positions it holds and draws its split: each money sub-account in its colour and the rest (positions, its own balance) in the group's colour; one part alone draws no split. |
| PA5 | A card writes the share of its limit in use and draws it; past the limit it writes by how much and the row takes the danger tone. |
| PA6 | A loan writes and draws its repaid share. A property writes its change since the purchase, the change in its tone. A reserve, a saving or a brokerage writes its yield (A208 R17, R21, R23, through `AccountYield` at the row's size). Every account of money draws its balance over 90 days in the group's colour (`AccountTrend`). |
| PA7 | A row writes one status, the open difference against the institution, and takes the warning tone; the balance after the pending settlements replaces the line when there is one (A275 PS6). "Conferida em" and "Nunca conferida" stay on the account's page. |
| PA8 | Text beside a mark and text beside text centre on the capitals (`text-box: trim-both cap alphabetic` with `(1lh - 1cap) / 2` of padding). Below 22rem of group width the mark steps down to 24 px, the columns close up and the name and the amount step down one size. |
| PA9 | While the balances load, the groups wait in the map's own anatomy (waiting-states): two group heads over their scale and rows of a mark, a name, an amount, a second line and a graphic at the rows' heights; the desk's table placeholder stays for the wide page. |
| PA10 | A row's second line is never empty: an account with no yield to say (no measured return), a loan with no schedule and a property with no valuation since the purchase write their institution, when the name does not say it, else their kind. |

## Cross-cutting questions

- R5: New key `balanceSheet.limitUsed` in pt-BR and en.
- R6: Percentages through `numberFormatter`; amounts through `MoneyFigure`.
- C2, C4: The split sums amounts of one parent in its currency; amounts go through `useMoneyFormat()`.
- T1: The trend and the yield end at the date of the balance sheet.
- R1 to R4, C1, C3, T2: Does not apply.
- B1 to B3, D1 to D5, S1: Does not apply: no table, operation, setting or data written.
- S2: Phone route `/accounts`, kind "Record work" (mobile.md M1); also the medium page below 1024 px, where the list stood before.
- S3: Does not apply: the rows open the same accounts.
- S4, X1, X2: Does not apply.
