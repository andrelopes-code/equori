package app

import (
	"context"
	"time"
)

const (
	EventTransactionRecorded  = "ledger.transaction_recorded.v1"
	EventTransactionCorrected = "ledger.transaction_corrected.v1"
	EventTransactionVoided    = "ledger.transaction_voided.v1"
	EventAccountOpened        = "ledger.account_opened.v1"
	EventAccountClosed        = "ledger.account_closed.v1"
	EventAccountReopened      = "ledger.account_reopened.v1"
)

// earliestDate is the default opening date: accounts without a known opening date accept any posting.
var earliestDate = time.Date(1900, 1, 1, 0, 0, 0, 0, time.UTC)

type Service struct {
	repo      Repository
	clock     Clock
	cal       Calendar
	ins       Instruments
	prices    Prices
	profiles  Profiles
	defaults  RegionDefaults
	contracts Contracts
}

func NewService(
	repo Repository,
	clock Clock,
	cal Calendar,
	ins Instruments,
	prices Prices,
	profiles Profiles,
	defaults RegionDefaults,
	contracts Contracts,
) *Service {
	return &Service{
		repo:      repo,
		clock:     clock,
		cal:       cal,
		ins:       ins,
		prices:    prices,
		profiles:  profiles,
		defaults:  defaults,
		contracts: contracts,
	}
}

// DryRun runs fn on a copy of s whose writes are rolled back, so a preview meets every refusal
// of the call it shows (ADR 041).
func (s *Service) DryRun(ctx context.Context, fn func(*Service) error) error {
	return s.repo.DryRun(ctx, func(r Repository) error {
		dry := *s
		dry.repo = r

		return fn(&dry)
	})
}

// Today is the date of the ledger's clock.
func (s *Service) Today(ctx context.Context) time.Time { return s.clock.Today(ctx) }
