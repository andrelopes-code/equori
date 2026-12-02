package app

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/planning/domain"
	"github.com/andrelopes-code/equori/internal/platform/money"
)

// Account is the part of a ledger account Planning checks.
type Account struct {
	ID, ParentID uuid.UUID
	Class, Kind  string
	Name         string
	SystemRole   string
	Instrument   money.Currency
	Closed       bool
}

// Valuation is the value of an account tree in one currency, the prices it used and the value
// of each instrument held.
type Valuation struct {
	Value  money.Money
	Prices []Price
	Parts  []ValuedPart
}

// ValuedPart is a quantity of one instrument held in a goal account and its value.
type ValuedPart struct {
	AccountID  uuid.UUID
	Instrument money.Currency
	Quantity   money.Money
	Value      money.Money
}

// Ledger is the part of the ledger module Planning reads (ADR 002).
type Ledger interface {
	AccountFacts(ctx context.Context, booksID int64) ([]Account, error)
	MissingPayees(ctx context.Context, booksID int64, ids []uuid.UUID) ([]uuid.UUID, error)
	BaseCurrency(ctx context.Context, booksID int64) (money.Currency, error)
	// TransactionFacts returns the book's transactions among ids; unknown ids are omitted.
	TransactionFacts(
		ctx context.Context,
		booksID int64,
		ids []uuid.UUID,
	) ([]domain.Transaction, error)
	// AccountTransactionsBetween returns the non-voided transactions with a posting on the
	// account dated in [from, to], by date.
	AccountTransactionsBetween(
		ctx context.Context,
		booksID int64,
		accountID uuid.UUID,
		from, to time.Time,
	) ([]uuid.UUID, error)
	// CategoryTotal sums the postings of a category subtree booked in [from, to), in minor
	// units of the base currency.
	CategoryTotal(
		ctx context.Context,
		booksID int64,
		categoryID uuid.UUID,
		from, to time.Time,
	) (int64, error)
	// CategoryMonthlyTotals is CategoryTotal for each month in [from, to), keyed by its first day.
	CategoryMonthlyTotals(
		ctx context.Context,
		booksID int64,
		categoryID uuid.UUID,
		from, to time.Time,
	) (map[time.Time]int64, error)
	// Balance is the booked balance of an account at the end of date, in its instrument.
	Balance(
		ctx context.Context,
		booksID int64,
		accountID uuid.UUID,
		date time.Time,
	) (money.Money, error)
	// ValuedBalance values the account and its sub-accounts in currency in; the error wraps
	// ErrPriceMissing when no stored price values an instrument.
	ValuedBalance(
		ctx context.Context,
		booksID int64,
		accountID uuid.UUID,
		date time.Time,
		in money.Currency,
	) (Valuation, error)
	// Commitment sums the installments of a card billed on the statement of month while it is open.
	Commitment(ctx context.Context, booksID int64, cardID uuid.UUID, month time.Time) (int64, error)
	// Installments sums the installments of a card billed on the statement of month, open or closed.
	Installments(
		ctx context.Context,
		booksID int64,
		cardID uuid.UUID,
		month time.Time,
	) (int64, error)
	// PriorInstallments returns the installments of a card billed on the statement of month of
	// purchases booked before month, one per charge (A129).
	PriorInstallments(
		ctx context.Context,
		booksID int64,
		cardID uuid.UUID,
		month time.Time,
	) ([]PlanInstallment, error)
	// OwnCategoryMonthlyTotals returns the own postings of each category of class by category and
	// first day of month in [from, to), in minor units of the base currency.
	OwnCategoryMonthlyTotals(
		ctx context.Context,
		booksID int64,
		class string,
		from, to time.Time,
	) (map[uuid.UUID]map[time.Time]int64, error)
	// OwnCategoryPostings returns the non-voided own postings of the categories of class booked in
	// [from, to), the latest first.
	OwnCategoryPostings(
		ctx context.Context,
		booksID int64,
		class string,
		from, to time.Time,
	) ([]CategoryPosting, error)
	// FirstPosting is the booked date of the earliest posting of the accounts and their
	// sub-accounts; false when they have none.
	FirstPosting(
		ctx context.Context,
		booksID int64,
		accountIDs []uuid.UUID,
	) (time.Time, bool, error)
}
