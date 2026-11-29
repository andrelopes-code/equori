package app

import (
	"context"
	"errors"
	"fmt"
	"math"
	"slices"
	"time"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/platform/money"
	"github.com/andrelopes-code/equori/internal/portfolio/domain"
)

// MaxReturnDays is the longest period of a return: fifty years with their leap days (return
// robustness RR1, amending return honesty HR2).
const MaxReturnDays = 18300

var (
	ErrNotFound = errors.New("not found")
	// ErrInvalidReturnRange: from is after to, or the period exceeds MaxReturnDays.
	ErrInvalidReturnRange = errors.New("invalid return range")
	// ErrReturnUndefined: no money was invested in the period, or the rate has no solution.
	ErrReturnUndefined = errors.New("return undefined")
)

// Flow is money that entered (positive) or left (negative) an account tree on a date, in the
// balancing currency of its transaction.
type Flow struct {
	Date  time.Time
	Value money.Money
}

// ReturnFlow is a Flow valued in the currency of the report.
type ReturnFlow struct {
	Date   time.Time
	Amount money.Money
}

// ReturnReport is the money-weighted return of an account tree over a period, its time-weighted
// return, its comparison with an index and its return net of inflation (amendment A208).
// AnnualBP, PeriodBP, Benchmark and Inflation are nil when undefined (RE2).
type ReturnReport struct {
	AnnualBP         *int
	Flows            []ReturnFlow
	Opening, Closing money.Money
	Profile          string
	PeriodBP         *int
	Benchmark        *Benchmark
	Inflation        *Inflation

	// Index names the daily index the report compares with, the named one or the region's default;
	// it is empty only when the region has none and none is named (amendment A208 R23).
	Index string

	// UnavailableReason says why Benchmark or its percent is absent (R23); Excluded lists the
	// income and expense of a cash tree treated as flows (R19).
	UnavailableReason string
	Excluded          *Excluded

	// StalePrices are the prices more than domain.StalePriceDays older than a day the report
	// valued, one per instrument (return robustness RR3).
	StalePrices []domain.StalePrice
}

// Return values the account tree the day before from and on to, values each external flow at the
// price of its date, and solves the annual rate of the result. in defaults to the base currency.
// The nil accountID is every brokerage tree of the book. index names the daily index of the
// comparison; "" takes the default of the book's region.
func (s *Service) Return(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
	from, to time.Time,
	in money.Currency,
	index string,
) (ReturnReport, error) {
	ids, err := s.treeIDs(ctx, booksID, accountID)
	if err != nil {
		return ReturnReport{}, err
	}

	report, err := s.returnOf(ctx, booksID, ids, from, to, in)
	if err != nil {
		return ReturnReport{}, err
	}

	if err := s.compare(ctx, booksID, ids, from, to, index, &report); err != nil {
		return ReturnReport{}, err
	}

	if report.AnnualBP == nil && report.PeriodBP == nil {
		return ReturnReport{}, ErrReturnUndefined
	}

	report.StalePrices = domain.WorstStale(report.StalePrices)

	return report, nil
}

// treeIDs is the account of the request, or every brokerage tree of the book for the nil one.
func (s *Service) treeIDs(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
) ([]uuid.UUID, error) {
	if accountID == uuid.Nil {
		return s.brokerageRoots(ctx, booksID)
	}

	return []uuid.UUID{accountID}, nil
}

// brokerageRoots lists the brokerage accounts that have no brokerage parent.
func (s *Service) brokerageRoots(ctx context.Context, booksID int64) ([]uuid.UUID, error) {
	accounts, err := s.ledger.AccountFacts(ctx, booksID)
	if err != nil {
		return nil, err
	}

	kinds := make(map[uuid.UUID]string, len(accounts))
	for _, a := range accounts {
		kinds[a.ID] = a.Kind
	}

	var roots []uuid.UUID
	for _, a := range accounts {
		if a.Kind == kindBrokerage && kinds[a.ParentID] != kindBrokerage {
			roots = append(roots, a.ID)
		}
	}

	return roots, nil
}

// returnOf is Return over the accounts taken as one tree: a flow between two of them is internal.
// It fails when no money was invested; an annual rate without solution leaves AnnualBP nil (RE2).
// The rate of a tree whose yield is recorded discounts the flows of R19 (RE5).
func (s *Service) returnOf(
	ctx context.Context,
	booksID int64,
	accountIDs []uuid.UUID,
	from, to time.Time,
	in money.Currency,
) (ReturnReport, error) {
	if to.Before(from) || to.Sub(from) > (MaxReturnDays-1)*24*time.Hour {
		return ReturnReport{}, ErrInvalidReturnRange
	}

	report, err := s.treeMoney(ctx, booksID, accountIDs, from, to, in)
	if err != nil {
		return ReturnReport{}, err
	}

	flows, err := s.solverFlows(ctx, booksID, accountIDs, from, to, report)
	if err != nil {
		return ReturnReport{}, err
	}

	cash := []domain.CashFlow{
		{Date: from.AddDate(0, 0, -1), Amount: -report.Opening.Amount()},
		{Date: to, Amount: report.Closing.Amount()},
	}
	for _, f := range flows {
		cash = append(cash, domain.CashFlow{Date: f.Date, Amount: -f.Amount.Amount()})
	}

	if !slices.ContainsFunc(cash, func(c domain.CashFlow) bool { return c.Amount < 0 }) {
		return ReturnReport{}, ErrReturnUndefined
	}

	if bp, ok := domain.AnnualReturnBP(cash); ok {
		report.AnnualBP = &bp
	}

	return report, nil
}

func (s *Service) returnCurrency(
	ctx context.Context,
	booksID int64,
	in money.Currency,
) (money.Currency, error) {
	if in != "" {
		return in, nil
	}

	return s.ledger.BaseCurrency(ctx, booksID)
}

// treeMoney values the accounts as one tree the day before from and on to, and each external flow
// of [from, to] at the price of its date, in in (the base currency when empty).
func (s *Service) treeMoney(
	ctx context.Context,
	booksID int64,
	accountIDs []uuid.UUID,
	from, to time.Time,
	in money.Currency,
) (ReturnReport, error) {
	in, err := s.returnCurrency(ctx, booksID, in)
	if err != nil {
		return ReturnReport{}, err
	}

	opening, openingStale, err := s.valued(ctx, booksID, accountIDs, from.AddDate(0, 0, -1), in)
	if err != nil {
		return ReturnReport{}, err
	}

	closing, closingStale, err := s.valued(ctx, booksID, accountIDs, to, in)
	if err != nil {
		return ReturnReport{}, err
	}

	flows, err := s.ledger.ExternalFlows(ctx, booksID, accountIDs, from, to)
	if err != nil {
		return ReturnReport{}, err
	}

	report := ReturnReport{
		Opening:     opening,
		Closing:     closing,
		StalePrices: append(openingStale, closingStale...),
	}

	for _, f := range flows {
		value, err := s.valueIn(ctx, f.Value, in, f.Date)
		if err != nil {
			return ReturnReport{}, err
		}

		report.Flows = append(report.Flows, ReturnFlow{Date: f.Date, Amount: value})
	}

	return report, nil
}

// valued sums the value of each account tree in currency in, with each price it used dated as
// the candidate of an old price of date (RR3).
func (s *Service) valued(
	ctx context.Context,
	booksID int64,
	accountIDs []uuid.UUID,
	date time.Time,
	in money.Currency,
) (money.Money, []domain.StalePrice, error) {
	total, err := money.New(0, in)
	if err != nil {
		return money.Money{}, nil, err
	}

	var used []domain.StalePrice

	for _, id := range accountIDs {
		v, prices, err := s.ledger.ValuedBalance(ctx, booksID, id, date, in)
		if err != nil {
			return money.Money{}, nil, err
		}

		if total, err = total.Add(v); err != nil {
			return money.Money{}, nil, fmt.Errorf("sum valued balances: %w", err)
		}

		for _, p := range prices {
			used = append(
				used,
				domain.StalePrice{Instrument: p.Instrument, ValuedOn: date, PricedOn: p.Date},
			)
		}
	}

	return total, used, nil
}

const (
	trailingDays      = 365
	minHistoryMonths  = 3
	maxTrailingMonths = 12
	daysPerMonth      = 30.4375
)

// TrailingReturn is the return of the accounts over the last 12 months, in basis points, with
// the whole months the window covers; approximate when the opening or the closing used a price
// more than domain.StalePriceDays old (return robustness RR7). ok is false, with no error, when
// the accounts have less than three months of postings, no external flow in the window, no price
// for a flow, or no solution (investments design 4.4, AG4).
func (s *Service) TrailingReturn(
	ctx context.Context,
	booksID int64,
	accountIDs []uuid.UUID,
	today time.Time,
	in money.Currency,
) (bp, months int, approximate, ok bool, err error) {
	first, found, err := s.ledger.FirstPosting(ctx, booksID, accountIDs)
	if err != nil || !found || first.After(today.AddDate(0, -minHistoryMonths, 0)) {
		return 0, 0, false, false, err
	}

	from := today.AddDate(0, 0, -trailingDays)
	if first.After(from) {
		from = first
	}

	report, err := s.returnOf(ctx, booksID, accountIDs, from, today, in)
	if errors.Is(err, ErrReturnUndefined) || errors.Is(err, ErrPriceMissing) {
		return 0, 0, false, false, nil
	}

	if err != nil || len(report.Flows) == 0 || report.AnnualBP == nil {
		return 0, 0, false, false, err
	}

	months = min(maxTrailingMonths, int(math.Round(today.Sub(from).Hours()/24/daysPerMonth)))
	approximate = len(domain.WorstStale(report.StalePrices)) > 0

	return *report.AnnualBP, months, approximate, true, nil
}
