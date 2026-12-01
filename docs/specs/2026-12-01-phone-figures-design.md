# Figures of a page on a phone

The figures of a page (`FigureGrid` with `FigureCard`) are a grid of stat cards on a desk. Below 600 px of page width the grid fell to one column of full-width cards: three or four boxes of equal weight that pushed the records below the fold and hid an overdue statement in the small print of one card. In the compact size class the figures are one panel: a lead figure on top and one row per other figure (Slotted OV-02, `docs/contributing/mobile.md` M2).

Approved mock: `docs/superpowers/mocks/2026-12-01-phone-figures-design/` (concept B, owner, 2026-12-01).

## Rules

| ID | Rule |
|---|---|
| PF1 | `FigureGrid` draws the panel when `usePageSizeClass()` is `compact`, and the grid of stat cards otherwise. `FigureCard` inside the panel draws a row; outside a `FigureGrid` it stays a stat card. |
| PF2 | The lead is the first figure with `attention="danger"`, else the first with `attention="warning"`, else the first figure. The stylesheet chooses it (`:nth-child(1 of ...)`), so a figure wrapped in a page's own component takes part. The lead moves to the top of the panel. |
| PF3 | A row is 4rem tall: the label and the value on the first line, the note and the change on the second. Every text holds one line. Without a change, the note takes the row's width. |
| PF4 | The lead shows the label, the value at the page's largest figure size with the symbol and the cents smaller, the change, the trend (a sparkline 5rem wide), and the note. A row draws no trend. |
| PF5 | A figure in attention paints its value and its note in the tone's text colour; the note states the threshold (OV-04). The label stays muted and no surface is tinted: a wash under text of three colours read as noise (owner, 2026-12-01). |
| PF6 | The change is the trend glyph of Slotted, turned over for a fall, and the share with its sign, in the tone `toneOf(trendOf(delta), goodWhen)` returns. A screen reader hears the direction word before the share. |
| PF7 | While a figure loads, its label stays and the value and the note are placeholders of their own width. A figure with no value shows a dash in the muted colour and its note. |
| PF8 | At 320 px no note, label or value is cut. `card.figure.committed` becomes "Comprometido" with the window in `card.committedNote`; `cards.nothingDue` shortens; the comparison date of `/accounts` is day and month. |

## Cross-cutting questions

- R5: New keys `figure.trend.up`, `figure.trend.down`, `figure.trend.flat` and `figure.empty` in pt-BR and en. `card.figure.committed`, `card.committedNote` and `cards.nothingDue` shorten in both languages.
- R6: The share is written through `numberFormatter` with the active tag; the comparison date through `formatDayMonthNumeric`.
- C4: Amounts go through `useMoneyFormat().summary`, so privacy mode masks them.
- R1 to R4, C1 to C3, T1, T2: Does not apply: no regional value or stored amount.
- B1 to B3, D1 to D5, S1: Does not apply: no table, operation, setting or data written.
- S2: Every phone route that draws a `FigureGrid` (`/accounts`, `/accounts/$id`, `/cards`, `/cards/$accountId`, the statement page, the entry result), kind "Record work" or "Overview" (mobile.md M1).
- S3: Does not apply: what the reader can do does not change.
- S4, X1, X2: Does not apply.
