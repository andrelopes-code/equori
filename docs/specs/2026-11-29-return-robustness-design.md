# Return robustness

Four corrections to the measurement of investments after the owner review of 2026-11-29: the longest period of a return, a price older than the day it values, a money-weighted rate with several solutions, and the cost method of a sale outside Brazil. Amends return honesty HR2 (`docs/specs/2026-11-13-return-honesty-design.md`), portfolio results PR9 (`docs/specs/2026-11-24-portfolio-results-design.md`) and investments design 4.3.

## Findings

| ID | Observed | Cause |
|---|---|---|
| F1 | A book with more than ten years of history has no money-weighted rate and no method layer for its whole history. A whole history above 20 years fails its comparison with an index. | `MaxReturnDays = 3660`; `marketdata.IndexRates` refuses a range above `MaxIndexRange` (7,320 days), and the return reads the rates of its whole period in one call. |
| F2 | A price dated weeks before the day it values enters the time-weighted return as the value of that day, and no figure says so. | The price lookup takes the latest price on or before the day, with no bound on its age; the quote warning of A222 MQ26 reads the valuation date only. |
| F3 | Flows that change sign three times (contribution, large withdrawal, contribution) give a rate that is one of three solutions. | `AnnualReturnBP` bisects between −99.99% and 100,000% and returns the first root it meets. |
| F4 | A sale in a book of the United States, Germany, Spain or Portugal removes the average cost of the holding. | `CostMethod` returns `average` for every region but BR. The law of these four regions takes the oldest units first. |

## Rules

**RR1 Longest period.** A return covers at most 18,300 days (`MaxReturnDays`), fifty years with their leap days, the bound of `MaxPriceRange`. Amends HR2: the presets of the return section are unchanged. Amends PR9: the annual money-weighted rate is stated for a period of at least 365 days and at most 18,300 days.

**RR2 Index rates of a long period.** The portfolio reads the daily and monthly rates of an index in consecutive windows of at most `MaxIndexRange` days and joins them in date order. `MaxIndexRange` stays the bound of one `GET /indexes/{id}/rates` request.

**RR3 Old price.** A valuation of a return or of a return series that uses a price dated more than 7 days (`StalePriceDays`) before the valued day reports that price. `stale_prices` of `getReturn` and of the return series, optional in the schema and always sent, lists one item per instrument: the instrument, the valued day and the price date of its largest gap, ordered by instrument code. The figures are unchanged. 7 days hold a weekend and a holiday week of a daily quote; a price observed once a month exceeds them.

**RR4 Mark.** An approximate return is marked by words in the muted tone, never by an alert (owner, 2026-11-29: discreet notices). The return block of the Results tab ends its period line with " · Rendimento aproximado" ("Approximate return") and a `HelpPopover` named "Sobre o rendimento aproximado" ("About the approximate return"). The popover holds the sentence "{count} ativos usam uma cotação com mais de 7 dias em alguma data do período." ("{count} assets use a quote older than 7 days on some date of the period."), singular for one, and one line per item, at most five: "{instrument}: cotação de {priced_on} usada em {valued_on}" ("{instrument}: quote of {priced_on} used on {valued_on}"). Beyond five, a last line reads "e mais {rest}" ("and {rest} more").

**RR7 Other surfaces.** The same mark reaches every figure that reads a time-weighted or money-weighted return of the tree:

- The yield section of an account page adds the count sentence of RR4 to its notes.
- The yield column of the Accounts screen ends its muted line with "aprox." ("approx."), on a desktop row and on a phone row.
- The trailing return of a goal carries `approximate`, true when the 12 months valued a price older than 7 days; the goal writes "Últimos {months} meses: {rate}, aproximado" ("Last {months} months: {rate}, approximate").
- Return by holding keeps its own rule: a year end valued with a price more than 14 days old withholds the return of that holding (`stale_since`).

**RR5 Several rates.** `AnnualReturnBP` evaluates the net present value of the flows on 2,000 equal steps of `ln(1 + rate)` between −99.99% and 100,000%. No sign change gives no rate. One sign change gives the rate that bisection finds inside that step. Two or more sign changes give no rate: several rates solve the flows, and none of them is the investor's rate. An exact zero on a step counts as one sign change. The time-weighted return is unchanged, so the verdict of HR3 still states the period return.

**RR6 Cost method by region.** `CostMethod` returns `fifo` for every instrument type in a book of region `US` (26 CFR 1.1012-1(c)(1): a lot not identified is the earliest acquired), `DE` (§ 20 Abs. 4 Satz 7 EStG, securities in collective custody), `ES` (Ley 35/2006, art. 37.2, homogeneous securities) and `PT` (CIRS, art. 43.º, securities of the same kind: the ones held longest). `BR` keeps `fifo` for `fixed_income` and `average` otherwise; any other region keeps `average`. A sale recorded before this change keeps the cost it posted; the lots of a holding replay that cost as A234 does for a book that changed method.

## Tax audit of Brazil

Owner, 2026-11-29: audit the Brazilian tax calculations. Each finding has its test.

**A1 Sale abroad in the monthly tax.** A sale of an instrument quoted in a currency other than the base entered both the monthly tax of variable income and the annual tax of the investments held abroad: the S637 gain of R$ 1,000.00 drew a DARF of R$ 150.00 and an annual tax of R$ 150.00. Since 2024 such a sale pays the annual tax only (Lei 14.754/2023 art. 2). `GainTax` reads the sales of instruments quoted in the base currency, by the criterion of `AbroadTax`.

## Decisions

| Question | Choice | Reason |
|---|---|---|
| Longest period | 18,300 days | The bound of the price range of market data; 50 years cover the history a personal book records. |
| Index rates above 7,320 days | Windows in the portfolio adapter | `MaxIndexRange` protects a public request; the portfolio needs the whole period. |
| Age of an old price | 7 days, neutral | A daily quote is at most 5 days old across a weekend and a holiday; no region sets the bound. |
| Old price: figure or flag | Flag only | The latest price on or before the day is the accepted value of an illiquid holding; the honest change is to say it. |
| Several rates | No rate | A rate chosen among several solutions is not the rate of the investor; the period return stays the verdict. |
| Grid of the rate | 2,000 steps of `ln(1 + rate)` | Steps of 0.008 in `ln(1 + rate)` separate rates 1 percentage point apart near zero; the cost is 2,000 evaluations of the flows. |
| Cost method outside Brazil | FIFO for US, DE, ES, PT | The legal default of each region; the regions that pool at average cost (CA, FR, IT, UK) keep the neutral `average`. |
| Past sales | Unchanged | A posted cost is a recorded fact (vision G8); replaying it is the rule of A234. |

## Cross-cutting questions

- R1: The cost method of US, DE, ES and PT is a case of `CostMethod` in `internal/ledger/region_defaults.go`. `StalePriceDays` and the grid are neutral.
- R2: A region without a case keeps `average`; the other rules hold in every region.
- R3: Does not apply: no value set grows.
- R4: Does not apply: `CostMethod` is an extension point already; its row in `docs/contributing/regions.md` lists the new regions.
- R5: The texts of RR4 and RR7 have catalog keys in pt-BR and en.
- R6: The dates of RR4 go through `formatDate`, the count through the catalog's plural.
- C1: No amount is added; `priced_on` and `valued_on` are dates.
- C2: Does not apply: no sum across currencies is added.
- C3: Unchanged: the price of a currency pair is listed as its instrument when it is old.
- C4: Does not apply: no amount is displayed.
- T1: The valued day and the price date are calendar dates of the book.
- T2: Does not apply: `StalePriceDays` counts calendar days.
- B1: Does not apply: no table.
- B2: Does not apply: no operation.
- B3: Does not apply: no setting.
- D1: Does not apply: no table.
- D2: Does not apply: no schema change.
- D3: A sale keeps its posted cost (RR6).
- D4: Does not apply.
- D5: Does not apply.
- S1: `getReturn` and the return series gain `stale_prices`, `TrailingReturn` of a goal gains `approximate`; `getReturn` changes its documented limit. No operation and no `Problem.code`.
- S2: Does not apply: `/portfolio` is desktop-only (ADR 027).
- S3: `investments.md` states the 18,300-day limit, the old-price notice and the absent rate of RR5; `investment_operations.md` states the cost method by region.
- S4: The tool view of the return carries `stale_prices`.
- X1: Does not apply: no scenario added; each rule has a module test.
- X2: RR6 is tested in a book of region `US`. RR1 to RR5 read no regional value.
