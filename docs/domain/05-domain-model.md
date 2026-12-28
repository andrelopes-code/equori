# 5. Domain model

Status: approved

This chapter defines, per context, the aggregates (consistency boundaries), their entities and value objects, and the rules each one enforces. An aggregate is the unit loaded, validated and saved in one database transaction; other aggregates are referenced by identifier only.

## 5.1 Shared value objects

| Value object | Definition | Rules |
|---|---|---|
| `Money` | Amount of a currency in integer minor units (`platform/money`, ADR 005). | \|amount\| ≤ 2^53 − 1. Arithmetic only within one currency. |
| `Quantity` | Amount of any instrument as an integer of units scaled by the instrument's `scale` (number of decimals). | BRL scale 2; JPY 0; MXRF11 scale 0; Bitcoin scale 8; fund shares scale 6. `Money` is the `Quantity` of a currency. In code, `money.Money` carries the instrument code and scale and represents both (P8 amendment A58). |
| `InstrumentCode` | Identifier of an instrument: ISO 4217 for currencies, exchange ticker or registry code for securities. | Unique per instance. |
| `AccountingDate` | Calendar day (ADR 005). | No time component. |
| `Period` | Half-open interval of accounting dates `[from, to)`. | `from < to`. |
| `ReferenceMonth` | Year and month identifying a statement or a budget period. | `2026-11`. |
| `Effective[T]` | A value of type T with a validity start date (T09). | Versions of the same subject never overlap (I08). |
| `Rate` | Exact decimal ratio, stored as an integer mantissa and a scale. | Used for prices and interest rates. Positive, at most 12 decimals. Conversion to `Money` rounds half to even, once, at the end, also across two rates. |
| `InstallmentNumber` | Pair `k / N`. | 1 ≤ k ≤ N ≤ 420. |

## 5.2 Ledger

### 5.2.1 Class diagram

```mermaid
classDiagram
  direction TB
  class Account {
    <<aggregate>>
    id
    name
    accountClass
    kind
    instrument
    parent
    institution
    openedOn
    closedOn
    yieldMode
    systemRole
  }
  class CardProfile {
    billingCycleRules: Effective~BillingCycleRule~[]
    creditLimits: Effective~Money~[]
    cards: Card[]
  }
  class BillingCycleRule {
    <<value>>
    closingDay
    dueDay
    closingDayAssignment
    dueDateAdjustment
  }
  class Card {
    holder
    lastFour
    virtual
    active
  }
  class Transaction {
    <<aggregate>>
    id
    date
    description
    payee
    tags
    version
    voidedAt
    origin
  }
  class Posting {
    id
    account
    amount: Quantity
    weight: Money
    status
    settledOn
    statement
    installment: InstallmentNumber
    installmentPlan
    originalAmount: Quantity
    memo
  }
  class Link {
    <<value>>
    type
    target
  }
  class Statement {
    <<aggregate>>
    id
    cardAccount
    referenceMonth
    closingDate
    dueDate
    closedAt
    financedBy
  }
  class InstallmentPlan {
    <<aggregate>>
    id
    cardAccount
    origin
    count
    principal: Money
    interest: Money
    monthlyRate: Rate
    status
  }
  class BalanceAssertion {
    <<aggregate>>
    id
    account
    date
    amount: Quantity
    source
  }
  class Reconciliation {
    <<aggregate>>
    id
    account
    date
    assertion
    difference
    resolution
  }
  class Payee {
    <<aggregate>>
    id
    name
  }
  class Institution {
    <<aggregate>>
    id
    name
    code
  }
  class Attachment {
    <<aggregate>>
    id
    transaction
    fileName
    mediaType
    size
    sha256
  }
  Account "1" *-- "0..1" CardProfile
  CardProfile *-- BillingCycleRule
  CardProfile *-- Card
  Transaction "1" *-- "2..*" Posting
  Transaction "1" *-- "*" Link
  Posting --> Account
  Posting --> Statement
  Posting --> InstallmentPlan
  Statement --> Account
  InstallmentPlan --> Transaction : origin
  BalanceAssertion --> Account
  Reconciliation --> BalanceAssertion
  Transaction --> Payee
  Attachment --> Transaction
  Account --> Institution
```

### 5.2.2 Account

| Field | Rule |
|---|---|
| `accountClass` | `asset`, `liability`, `equity`, `income`, `expense`. Immutable. |
| `kind` | Required for `asset` and `liability`, absent otherwise. Allowed pairs in the table below. Immutable after the first posting. |
| `instrument` | One per account. Immutable after the first posting. A brokerage account holding several securities is a parent account with one child per instrument (cash child plus one child per security). A security is held only by a `brokerage` child whose parent is a `brokerage` account in the security's quote currency; a parent whose children hold more than one instrument has a balance only valued in a currency (P8 amendment A63). An instrument has an optional `subtype` (`^[a-z0-9_]{2,40}$`) that refines its type; the owner's jurisdiction maps type, subtype and exchange to a tax class and the class to the treatment of an income (A122). |
| `parent` | Same user, same class. Balance accounts: same institution. A parent of a balance account has no postings of its own; its balance is the sum of its children. Categories form a tree of any depth. An account is never its own ancestor (A73). |
| `openedOn`, `closedOn` | Postings only between them (I09). `openedOn` moves earlier, never later, so history before it can be recorded (A210). A file import that would create a line before `openedOn` is refused whole with both dates, and the client offers the move (A263). Closing an account closes its open descendants and requires no posting after the date; an asset, liability or equity account also requires a zero balance. An open account never has a closed parent: reopening an account reopens its closed ancestors. System accounts are never closed (A74). Merging a category moves its postings (one new version per transaction, amounts and memos kept), its children and its references to the destination and closes it (A75). |
| `yieldMode` | `none`, `auto` (F6). Default `auto` for kind `reserve`, `none` otherwise. |
| `systemRole` | Marks accounts the domain refers to: `opening_balances`, `adjustments`, `transfers_in_transit` (A88), `uncategorized_expense`, `uncategorized_income`, `yield`, `discounts`, `interest`, `taxes`, `fees`, `realized_gains`, `realized_losses`. Created with the user; renamable, not deletable. |

| Kind | Class | Notes |
|---|---|---|
| `checking`, `savings`, `cash`, `wallet`, `benefit`, `reserve` | asset | `reserve` is a child of a `checking` or `wallet` parent account. |
| `brokerage` | asset | Parent with one child per instrument held. |
| `receivable` | asset | One per counterparty. |
| `property` | asset | A good valued at the amount the user states; outside the liquidity indicator; its own group `property` in the allocation by type (A259). |
| `credit_card` | liability | Has a `CardProfile`. |
| `loan` | liability or asset | Liability when taken, asset when given. |
| `payable` | liability | One per counterparty. |

### 5.2.3 Transaction and postings

| Rule | Statement |
|---|---|
| I01 (refined) | Each posting has an `amount` in its account's instrument and a `weight` in the transaction's balancing currency. The weights of a transaction sum to zero. When the account instrument is the balancing currency, `weight = amount`. When it differs, `weight` is the explicit value of the posting in the balancing currency, and `weight / amount` is the rate used (B05). |
| I02 | At least two postings. |
| Balancing currency | The user's base currency, chosen at provisioning (`DefaultBaseCurrency` in `internal/ledger/region_defaults.go` proposes `BRL` for region `BR` and nothing otherwise), unless every posting shares another currency, in which case that one. |
| Posting status | `pending`, `cleared`, `reconciled` (chapter 2). The transaction has no status of its own. |
| `settledOn` | Date the institution settled the posting, when it differs from the transaction date (debit purchase on Saturday, settled on Monday). Balances can be computed by transaction date (default) or by settlement date (the institution's view, used in reconciliation). |
| `statement` | Required on card account postings, forbidden on others (I03, I04). |
| `installment`, `installmentPlan` | Set together, only on card postings that belong to a plan. |
| `originalAmount` | Amount in the currency of the original charge when it differs from the account instrument (foreign purchase on a BRL card, M11). Informational; the rate is `amount / originalAmount`. A currency other than the account instrument, non-zero, with the sign of the amount (P8 amendment A64). |
| Correction | A correction creates version n+1 of the same transaction and keeps version n in history. Allowed while no posting of the transaction is `reconciled` (I05); a correction that keeps the date, the links and every posting outside the categories is allowed on a reconciled one too, and the kept postings stay `reconciled` (A276, A281). Otherwise the change is a new transaction linked `correction_of`. |
| Void | Sets `voidedAt`; the transaction stops counting in every balance and leaves the uncategorized queue, since it cannot be categorized (A105). Same restrictions as correction. |
| Reimbursement | The repayment of recorded expenses by an inflow (A117). The inflow holds a list of allocations, one per expense, each stored as a `reimbursement_of` link with the amount it repays. The category side of the inflow is, for each allocation, negative postings on the expense categories of that expense, in proportion to their amounts, plus the unallocated rest on Uncategorized income. The non-voided reimbursements of an expense never total more than its expense category amounts. The list is replaced as a whole. A correction that names no links keeps the ones the transaction has; an empty list clears them. Recategorizing an expense afterwards does not move the reimbursements. |
| Origin | `manual`, `import`, `schedule`, `system` (yield, adjustment, revolving). Informational. |

Example of I01 with two currencies (exchange of 5,483.00 BRL into 1,000.00 USD):

| Account | Amount | Weight (BRL) |
|---|---|---|
| Checking (BRL) | −5,483.00 BRL | −5,483.00 |
| Wise (USD) | +1,000.00 USD | +5,483.00 |
| Sum of weights | | 0.00 |

### 5.2.4 Statement

```mermaid
flowchart LR
  P[Previous statement<br/>unpaid amount] --> O[Opening amount]
  O --> D[Amount due]
  C[Charges billed:<br/>purchases, installments, fees, interest] --> D
  R[Credits billed:<br/>refunds, cashback] --> D
  D --> S{Payments:<br/>role payment}
  S --> U[Unpaid amount<br/>carried to next]
```

| Rule | Statement |
|---|---|
| Creation | A statement exists for every reference month from the card's first posting to the last statement with a billed installment. It is created on demand by the billing service. |
| Dates | By precedence: the owner's facts, the aggregator's facts, the projection of the billing cycle rule in force for that reference month (T05, A86). The rule closes on `closingDay` or `closingDaysBeforeDue` days before the nominal due date (A87); `closingAdjustment` shifts the projected and the reported closing date, and `dueDateAdjustment` (`following` by default) shifts the projected due date (T06). Stored on creation. A change of facts re-dates the statement, also after its closing date; a new rule version re-dates the statements from its effective month whose closing date has not passed, the closing day included; a version for a month that already has one replaces it. Re-dating bills again the card postings billed by a date that the new dates move (A86). |
| Facts | What the institution reported for the statement: closing date, due date, total, minimum payment; source `aggregator` (a Pluggy bill) or `owner`, the owner's winning (A85). The statement read returns them with the amount difference, amount due − total (A92); a sync reconciles a closed statement whose difference is zero. |
| Billing | Every card posting is billed on the statement of its cycle: an explicit statement, else the line's bill, else the first statement whose stored closing date is after its date (T04, A86). A payment is billed on the statement of its date, not on the one it pays (A89). A pending posting stays on its statement when the institution reports the statement: an aggregator can still report as pending a line the institution billed. A posting changes statement only by the bill its line states or by the owner, never by a guess; a difference with the reported total shows, with the postings that may explain it as a proposal (A141 replaces the move of A90). Each card posting stores its statement basis: `date`, `owner` (a statement the owner chose) or `institution` (a line's bill); a correction keeps an `owner` or `institution` statement unless it names another. A posting is provisional while its basis is not `institution`, its statement is not reconciled, it belongs to no installment plan and it is dated within 10 days before the closing date (A136). |
| Amount due | Opening amount + charges − credits − payments, all billed on the statement: the card balance at closing and the institution's bill total. Derived, never stored (A89). Open amount = amount due − the unpaid amount of the previous statement while that statement is `open`, `closed` or `partially_paid`: the institution's open bill, which carries an unpaid previous statement only once it is overdue (A138). A statement after the open one therefore shows the amount of its own cycle. |
| Opening amount | The previous statement's amount due (revolving credit and credit balances carry without a rule of their own). |
| Settlement | The credits and payments of the next statement dated after the closing date and on or before today, in date order, settle the amount due (A96: a credit dated before the closing, such as the reversal of a cancelled installment, nets against the next statement); unpaid = amount due − settled, never negative. Credits that settled the previous statement are prior credits; payments beyond them are early payments; billed amount = amount due + early payments (A89). |
| Difference proposal | On a closed, unreconciled statement whose amount due differs from the institution's total, the smallest set of its provisional postings (at most the 20 latest) whose move to the next statement closes the difference, latest dates first; the owner confirms the move, which corrects each transaction with an `owner` basis. A difference no set closes and that is at most one minor unit per posting reads as a rounding difference of the source (A137). |
| Settling reported statements | A closed statement whose amount due equals the institution's total is reconciled after each sync that delivers bills and after every recorded, corrected or voided transaction on the card (A92, A139). |
| Status | Derived from dates, amount due and settlement: `open` before closing; after it `paid` (amount due ≤ 0 or unpaid 0), `overdue` (after the due date), `partially_paid`, `closed`; `financed` (chapter 3, 3.4.1, A89). |
| Reference month | The month of the due date. With `closingDay`, the closing date falls in the reference month when `closingDay < dueDay`, otherwise in the previous month (P2 amendment A1). |
| Closed | After `closingDate` the statement is closed; postings may still be added (back-fill, late issuer charges). Its postings become immutable when reconciled (I05, amendment A3). |

### 5.2.5 Installment plan

| Rule | Statement |
|---|---|
| Split | Principal ÷ N in minor units; the remainder goes to the first installment (1,000.00 in 3× = 333.34 + 333.33 + 333.33). Imported data overrides the split: a line that confirms an installment sets its amount and, with a bill, its statement, and the later unconfirmed installments follow it; a plan created from a line takes the total the source reports when its split gives the line its amount (A90). |
| Interest | For plans with interest, the total interest is recorded at purchase in the `interest` category; installment amounts are (principal + interest) split as above. |
| Statements | Installment k is billed on statement `firstStatement + (k − 1)` (T07). |
| Refund, cancellation, anticipation | Recorded as new transactions linked to the origin (F3). The plan keeps the running totals; refunded + cancelled ≤ principal + interest (I06). |
| Status | `active` (unbilled installments remain), `completed`, `cancelled`, `anticipated`. Derived from its postings. |
| Statement financing | A plan whose origin is a financing transaction instead of a purchase (M09). |

### 5.2.6 Balance assertion and reconciliation

| Rule | Statement |
|---|---|
| Assertion | Amount in the account instrument at the end of a date, by settlement date. Immutable; a new assertion supersedes it. |
| Difference | Assertion amount − balance by settlement date at that date. |
| Resolution | `none` (difference is zero), `yield` (F6 auto), `adjustment`, `transactions_added`. |
| Effect | On resolution, the account's postings with settlement date ≤ assertion date become `reconciled`. |
| Scope | Leaf balance accounts. A parent account or a category is rejected (P3 amendment A9). |
| Order | An assertion or resolution dated before the account's last reconciliation is rejected until an unlock. |
| Yield | One transaction on the assertion date: account +difference, income "Yield" (P3 amendment A10). |
| Adjustment | One transaction on the assertion date: account +difference, equity "Adjustments". `transactions_added` requires a zero difference recomputed from the current postings. |
| Statement | A card statement is reconciled when its closing date has passed and the institution's amount due equals the derived amount due; the statement's postings become `reconciled` (P3 amendment A7). |
| Unlock | From a date: the account's reconciliations dated on or after it are deleted; its reconciled postings settled on or after it, and every posting of a deleted statement reconciliation, return to `cleared` (P3 amendment A8). |

## 5.3 Planning

```mermaid
classDiagram
  direction LR
  class Schedule {
    <<aggregate>>
    id
    kind
    template: TransactionTemplate
    terms: Effective~ScheduleTerms~[]
    pauses: Period[]
    endsOn
    matchTolerance
    graceDays
  }
  class ScheduleTerms {
    <<value>>
    recurrence: RecurrenceRule
    amount: Money
  }
  class RecurrenceRule {
    <<value>>
    frequency
    interval
    dayOfMonth
    weekday
    ordinal
    businessDayOrdinal
    adjustment
    start
    until
    count
  }
  class Occurrence {
    <<aggregate>>
    id
    schedule
    sequence
    expectedDate
    expectedAmount
    state
    transaction
  }
  class Budget {
    <<aggregate>>
    id
    category
    period
    amounts: Effective~Money~[]
    rollover
  }
  class Goal {
    <<aggregate>>
    id
    accounts
    target: Money
    dueOn
  }
  Schedule *-- ScheduleTerms
  ScheduleTerms *-- RecurrenceRule
  Schedule "1" --> "*" Occurrence
```

| Rule | Statement |
|---|---|
| Recurrence | `frequency` ∈ daily, weekly, monthly, yearly; `interval` ≥ 1. `daily` counts days from `start`, `weekly` keeps the weekday of `start`, `yearly` the month and day of `start`. Monthly selectors, exactly one: `dayOfMonth` (1–31, or −1 for last day, T02), `weekday` + `ordinal` (2nd Tuesday, last Friday), `businessDayOrdinal` (1–23, −1 for last). A missing Nth weekday or Nth business day resolves to the last one of the month. `adjustment` for non-business days, after the selector and never for `businessDayOrdinal`: `none` (default), `following`, `preceding`, `modified_following`; business days follow calendar `br_banking`. End: `until` (inclusive) or `count` or neither; both apply to the unadjusted dates (P7 amendment A48). |
| Template | One balance account, one counterpart (a category, or a balance account for `transfer` and `savings`), an optional payee and a description, which is renamed in place (A198) and whose first date moves earlier (A199); amounts come from the terms (A46). |
| Occurrence identity | `(schedule, sequence)`; sequences count the dates of the schedule from 1 and never change when terms change, so realized, skipped and moved occurrences stay attached (A49). |
| Terms change | Effective-dated (T09) after the latest version: each version produces the dates of its rule up to the next version's date and continues the sequence; expected occurrences after the date that were not moved are regenerated; realized occurrences never change (A49, A52). |
| Terms revision | Only the latest version is revised or removed; the first version changes its amount only and is never removed (A269). |
| Budget | One per category, monthly, effective-dated amounts. Spent = postings in the category subtree booked in the month (accrual view), positive for income categories; available = planned + carried − spent; carried = the previous month's available when `rollover` is true, possibly negative (A54). |
| Budget plan | The plan of month M distributes a reference income across budgets (`docs/specs/2026-10-27-budget-plan-design.md`, A129 to A132). The reference is the user's one choice of source: expected income (occurrences of `income` schedules in M, expected or realized), average income (own postings of income categories over the months M−3 to M−1 on or after the first posting, at most three, divided by their number, half away from zero) or a fixed amount; without a choice, the first source with a figure in that order. Unassigned = reference − installments billed on statements of M for purchases booked before M − `savings` occurrences of M − the amounts in force of the budgets with no budgeted ancestor. Its rows are every budgeted expense category and every open expense category with own spending over M−3 to M−1 and no budget on it or above it. A plan save, from the current month on, sets each listed category's amount from M on in one transaction: the version of M is replaced, later versions stay, and a category without a budget gets one without rollover when its amount is above zero. The plan also stores one savings target in basis points of the reference, cleared by a save without it, and returns the savings rate (savings ÷ reference, truncated), the target amount (reference × target, rounded half up) and the gap (target − savings, at least zero) while the reference is above zero (`docs/specs/2026-11-01-savings-target-design.md`, A187 to A189). |
| Return | The money-weighted annual return of an account tree over a period of at most 366 days: the internal rate of return of the opening value on the day before the period (an outflow of the investor), each external flow (the negated weights of the postings on asset and liability accounts outside the tree in the transactions that also touch it) and the closing value, days over 365, in basis points rounded half to even; undefined when no money was invested (A123). |
| Allocation and net worth | The assets of a date, each account counting its own balance valued in one currency, grouped by instrument type, quotation currency or institution, with shares in basis points that add up to 10000; the net worth is the assets minus the liabilities, which are the liability balances as a positive amount (A125). |
| Unit tax | A corporate action of a fund (A236 FC25, FC26): the fund cancels units on the last business day of May and of November of the region to pay the income tax on the gain; the units leave the holding without changing its cost basis, and the tax is a credit on the system account Prepaid income tax (asset, created by the first unit tax of the book) against the equity account Adjustments. The dates are an event of kind unit_tax. |
| Issuer exposure | The market value of the fixed income holdings of one issuer (key: scheme and identifier, else the folded name) in the base currency, split into the value of the subtypes the deposit guarantee of the jurisdiction covers and the rest; above the limit per issuer the covered value is an excess, and a total covered value above the limit per period sets a note. A holding without a price is listed apart and left out (A236 FC22, FC23). |
| Fixed income event | A payment of a held fixed income contract on a date of its terms, moved to the next business day: interest (the coupon per unit times the units held the day before), amortization (units × amortized bp ÷ residual bp, at the principal per unit), maturity (the remaining units at the principal, or at the price when the terms hold no payment). Its state is upcoming, due or recorded, the last when an income of type coupon or interest, or a sale of at least its units, falls on the account within 7 days (A236 FC10, FC17, FC18). |
| Fixed income application | One operation (`createFixedIncomeApplication`, tool `record_fixed_income`) defines a contract owned by the book, with code `RF.<YYMMDD of maturity>.<5 characters>` from the application id, scale 6, face value 1.00 of the brokerage currency, and buys it for the amount: quantity is amount ÷ unit price at scale 6, the trade price amount ÷ quantity, so the gross is the amount. A contribution names the contract and takes its chosen price on or before the date. The same application id answers with the recorded purchase; a failed purchase deletes the contract it defined (A236 FC11 to FC15). |
| Fixed income accrual | A `fixed_income` instrument with terms (face value, issue and maturity dates, index, percent of the index, annual spread, day count, calendar, daily liquidity, redeemable from) is priced; bus252 counts the cdi business days or, with `calendar_id`, the business days of that calendar, and a daily index ignores `calendar_id` (A236) each day from the issue date: the cdi factor is the product of 1 + rate × percent over the published business days; any other index applies its monthly rates from the day after each month ends, for months that begin on or after the issue date; the spread is the 252nd (bus252, cdi business days) or 365th (act365) root of 1 + spread raised to the number of days. Prices carry source `accrual` and priority 3, so a manual or csv price wins; new terms delete them; nothing is priced after maturity (A126). With payment dates (A236 FC6 to FC8), the interest restarts at 1 on the first priced day after each interest date, moved to the next business day of the calendar; the monthly index keeps its product since the issue; an amortization reduces the quantity, not the price. |
| Goal | Current = sum of the booked balances of its balance accounts today; remaining = max(target − current, 0); progress in basis points, rounded down, within [0, 10000] (A55). A goal is edited by name, target, due date and accounts, and deleted without touching its accounts; one that cannot be measured is never stored (S119, S120). The balance of a goal account includes its sub-accounts, each instrument valued at its stored price, so a brokerage account counts as a whole; a goal never holds an account and one of its sub-accounts (A120, S121). The goal also reports the return of its accounts over the last 12 months when they hold at least three months of postings and an external flow in the window (A124, S130). The goal also lists its parts: for each goal account, each instrument held with its quantity and its value in the goal currency (A121). |

## 5.4 Classification

```mermaid
classDiagram
  direction LR
  class Rule {
    <<aggregate>>
    id
    name
    priority
    enabled
    stopProcessing
    conditions: Condition[]
    actions: Action[]
  }
  class Condition {
    <<value>>
    field
    operator
    value
  }
  class Action {
    <<value>>
    type
    parameters
  }
  class PayeeAlias {
    <<aggregate>>
    id
    pattern
    matchType
    payee
  }
  class Suggestion {
    <<aggregate>>
    id
    conditions
    actions
    examples
    state
  }
  Rule *-- Condition
  Rule *-- Action
```

| Rule | Statement |
|---|---|
| Condition fields | description, raw description (the description of version 1), payee, amount (the negated sum of the category postings: an expense is negative), absolute amount, account (a balance-sheet account of the transaction), account kind, source (transaction origin), transaction date weekday, day of month, installment present. |
| Operators | equals, contains, starts with, regex (RE2), between, greater than, less than, in list, per field as in the table below. All conditions of a rule must hold. |
| Text | Text operators compare normalized text: Unicode lowercase, Latin letters U+00C0–U+017F without diacritics, inner whitespace collapsed, trimmed (`São João` equals `SAO JOAO`). `regex` applies to the original text (P5 amendment A26). |
| Actions | set category, set payee, add tags, split by percentages (basis points, rounded toward zero), fixed amounts and one remainder part. transfer to an asset or liability account, mark reimbursable to a receivable account (S18). A rule has at most one of set category, split, transfer and mark reimbursable (P5b amendment A31). |
| Order | Rules run by ascending priority. The first matching rule that sets a category or split decides the category, the first that sets a payee decides the payee, tags accumulate; a matching rule with `stopProcessing` ends evaluation. A rule whose action cannot apply (category closed on the date, another currency, fixed parts above the total) is skipped (P5 amendment A21). |
| Payee aliases | Applied to the raw description of a transaction without payee, before rules. Order: equals, starts with, contains, regex; within a type the longer pattern first, then the older alias (A22). |
| Payee history | Without a rule category and with a payee, the category of the most recent non-voided transaction of that payee whose only category posting is categorized and of the same class (A23). |
| Precedence | Manual categorization > rule > source category > payee history (F5). Automatic categorization acts only on transactions whose category postings are all uncategorized (A17). |

| Condition field | Operators | Value |
|---|---|---|
| description, raw description | equals, contains, starts with, regex, in list | text up to 200 characters, or a list of up to 100 |
| payee, account | equals, in list | id or list of ids |
| amount, absolute amount | equals, greater than, less than, between | `Money`, or two for between; holds only in the same currency |
| account kind, source, weekday | equals, in list | enumerated value or list |
| day of month | equals, greater than, less than, between, in list | 1–31 |
| installment present | equals | boolean |

## 5.5 Ingestion

```mermaid
classDiagram
  direction LR
  class Integration {
    <<aggregate>>
    id
    provider
    name
    sealedCredentials
  }
  class ExternalInvestment {
    externalId
    type
    subtype
    issuer
    terms
    balance
    balanceDate
    brokerage
    instrument
  }
  class InvestmentMovement {
    externalId
    kind
    date
    amount
    state
    transaction
  }
  class Connection {
    <<aggregate>>
    id
    integration
    externalItemId
    providerStatus
    lastItemUpdateAt
    lastSyncedAt
    lastError
  }
  class ExternalAccount {
    <<entity>>
    externalAccountId
    type, subtype, name
    numberLast4
    currency
    mapping: ledgerAccount, syncFrom | ignored
    lastSyncedOn
    lastAssertedBalance
  }
  class ImportBatch {
    <<aggregate>>
    id
    source
    connection
    account
    period
    counts
    startedAt
    completedAt
  }
  class ExternalRecord {
    <<aggregate>>
    id
    batch
    externalId
    dedupKey
    rawPayload
    normalized: NormalizedRecord
    state
    transaction
  }
  class NormalizedRecord {
    <<value>>
    date
    settledOn
    amount
    description
    installment
    statementHint
    category
    balanceAfter
  }
  Integration "1" --> "*" Connection
  Connection *-- ExternalAccount
  Connection *-- ExternalInvestment
  ExternalInvestment *-- InvestmentMovement
  ImportBatch "1" --> "*" ExternalRecord
  ExternalRecord *-- NormalizedRecord
```

| Rule | Statement |
|---|---|
| Aggregator investment | A sync stores each fixed income investment of a connection and each of its movements once, by external id. A movement is a proposal (application, contribution, sale with its taxes, income) that writes to the ledger only when confirmed, and a confirmation has an undo; the balance of a linked investment with no pending movement becomes a price at its date (A236 FC27, FC28). |
| Deduplication key | SHA-256 of the account, the source and the source external id when the source provides a stable one (Pluggy transaction id, OFX FITID, a CSV id column); otherwise of the account, date, amount, normalized description (lowercase, trimmed, inner spaces collapsed) and the ordinal of identical records in the same file. Line keys leave the source out, so a line seen in a CSV export and in an OFX file without FITID is one record. |
| Ledger link | A created or matched transaction stores the external record id, unique per user (P4 amendment A11). |
| Matching | Ingestion reads the account's postings whose transaction is not voided and carries no external record, within ±10 days, of the record's sign and within 20% of its amount (A98), and scores each: amount identical +6, within 1% +3, otherwise −2; same day +3, 1–3 days +2, 4–10 days −1; same payee +4, other payee −6, without a payee on one side description words overlapping by half +2 (A99). Lines are settled best score first, one posting per line; zones: link, probable, ambiguous, new (A100). Entries the institution never confirmed are listed per account (A103). |
| CSV profile | Per account: delimiter, header rows, date column and layout, an amount column or debit and credit columns, decimal separator, description and id columns, amount sign (P4 amendment A13). |
| Encoding | Bytes that are not valid UTF-8 are read as Windows-1252 (P4 amendment A15). |
| States | `received`, `ignored` (duplicate), `matched`, `created`, `needs_review`, `discarded` (owner decision), `withdrawn` (the aggregator stopped returning the line; P6 amendment A38). |
| Credentials | An integration holds one aggregator application's client id and secret, sealed with AES-256-GCM under `EQUORI_SECRET_KEY` and bound to its row (ADR 008); a user may hold several (P6 amendment A34). An integration with connections cannot be deleted. |
| Account mapping | An external account maps to one leaf balance account of its currency and a compatible kind (`CHECKING_ACCOUNT` to checking, `SAVINGS_ACCOUNT` to savings or reserve, `RESERVED_BALANCE` to reserve, `CREDIT_CARD` to credit_card) from a start date, or is ignored; one ledger account takes one external account (A35). Only the last four digits of the number are stored. |
| Aggregator facts | An aggregator record keeps the line's status (`PENDING`, `POSTED`), bill due date, installment, category, balance after and card line type, to detect later changes (A36, A88), and describes a change the ledger did not take (`unapplied_change`). |
| Card line type | Pluggy `operationType` `PAGAMENTO_FATURA` is a card `payment` booked against `transfers_in_transit` until the paying account's line pairs with it; `ESTORNO` is a `credit`; a classification rule action types a payment for sources without a type. A later type rewrites a line recorded as a credit unless it changed since its import (A88). |
| Provisional line | A pending card line without a bill and a posted line of the same amount within 3 days in one read are one line; the pending one is dropped or withdrawn (A91). |
| Repeated payment | A new card credit with the amount of a recorded credit within 3 days, one of the two a payment, waits for review as `repeated` (A142). |
| Card sync start | A card's first sync reads from the cycle that holds `sync_from` and opens a card without an opening balance with the total of the bill before it (A93). |
| Installment plan key | A card installment line belongs to the plan keyed by card, purchase date, installment count and description without the installment mark (A40). |
| Isolation | Integrations, connections, mappings and API keys belong to one user; the same item may be connected by two users (A45). |

## 5.6 Portfolio and market data

| Aggregate | Fields | Rules |
|---|---|---|
| `Instrument` (Market data) | code, type, scale, name, currency of quotation, exchange (MIC), tax class, owner (book, absent when public), issuer (name, scheme, identifier) | Type is universal (`stock`, `reit`, `etf`, `depositary_receipt`, `fixed_income`, `fund`, `crypto`, `currency`). The tax class is derived from type and exchange by the owner's `Jurisdiction`; under `br`, `reit` on `BVMF` is `fii` and `depositary_receipt` on `BVMF` is `bdr`. Tax class drives D1. A public instrument has no owner; an owned instrument is `fixed_income`, visible to its book only, and deleted with it. The issuer scheme validates the identifier (`br_cnpj`: numeric or alphanumeric CNPJ). |
| `Price` (Market data) | instrument, quote instrument, date, value: `Rate`, source | Instance-wide. One chosen price per instrument, quote and date: the lowest priority (`manual` 1, `csv` 2, any registered feed identifier 3: `bcb_ptax`, `b3_cotahist`, `ecb`), then the latest recorded. The price at a date is the chosen price of the latest date on or before it (P8 amendment A60). |
| `Holiday` (Market data) | calendar, date, name | Calendars: `br_banking` (Brazilian national holidays) and `weekend` (Saturdays and Sundays only); the default follows the owner's region. |
| `Position` (Portfolio, derived) | account, instrument, date, quantity, cost basis | Rebuilt from Ledger postings. Buys add cost including fees. A sale reduces cost at average cost = cost basis ÷ quantity (Receita Federal method), except a fixed income security in a book of region `BR`, whose sale and custody transfer remove the oldest purchase lots first, the lots derived from the postings (A234). |
| `RealizedResult` (Portfolio, derived) | sale transaction, instrument, quantity, cost, proceeds, result, tax class, month | Input for monthly tax rules (exemptions, day trade) in a later feature (D1). |
| `IncomeEvent` (Portfolio, derived) | transaction, instrument, type, gross, withheld | Types and tax treatment per chapter 3, F9. |

## 5.7 Domain services

| Service | Context | Responsibility |
|---|---|---|
| Billing | Ledger | Resolves the statement of a card posting (T04, T05, T07), creates statements on demand, enforces I03–I05. |
| Installment scheduler | Ledger | Builds installment postings for a purchase or financing (5.2.5). |
| Balance calculator | Ledger | Balance at a date, by transaction or settlement date; daily series; parent aggregation; multi-currency totals through stored weights and prices. |
| Reconciler | Ledger | Difference, yield and adjustment resolution (5.2.6). |
| Occurrence generator | Planning | Expands recurrence rules into dates (T01, T02, T06). |
| Matcher | Ingestion, Planning | Finds candidate transactions for an external record or an occurrence. |
| Rule engine | Classification | Evaluates rules (5.4). |
| Business-day calendar | Market data | Shifts dates and counts business days for a named calendar. |

## 5.8 Decisions in this chapter

| ID | Decision | Alternative not taken |
|---|---|---|
| DM1 | Every posting stores its weight in the balancing currency explicitly. | Rate × amount computed on read: introduces rounding differences between reads. |
| DM2 | Interest of an installment purchase is recorded in full at purchase, in the `interest` category. | Interest spread per installment: more postings, same cash view. |
| DM3 | The rounding remainder of an installment split goes to the first installment, unless imported data says otherwise. | Last installment. |
| DM4 | A correction is a new version of the same transaction while nothing in it is reconciled; afterwards only compensating transactions. | Compensating transactions only: noisy history for typo fixes. |
| DM5 | One instrument per account; brokerage accounts are parents with one child per instrument. | Multi-instrument accounts: balance is no longer a single number. |
| DM6 | Statements are aggregates with stored dates; their amounts are derived from postings. | Statement totals stored: duplicate state that can diverge. |
