package app

import (
	"context"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/planning/domain"
)

// checkScheduleBrokerage checks that the brokerage of the schedule, when set, is an open
// top-level brokerage of the book, on a savings schedule without a goal (A278, SB1).
func checkScheduleBrokerage(accounts map[uuid.UUID]Account, sch domain.Schedule) error {
	if sch.BrokerageID == uuid.Nil {
		return nil
	}

	b, ok := accounts[sch.BrokerageID]
	if ok && b.Class == "asset" && b.Kind == "brokerage" && b.ParentID == uuid.Nil && !b.Closed &&
		sch.Kind == domain.Savings && sch.GoalID == uuid.Nil {
		return nil
	}

	return &domain.FieldError{
		Field:   "brokerage_id",
		Message: "must be an open brokerage without a parent, on a savings schedule without a goal",
		Err:     domain.ErrValidation,
	}
}

// changeBrokerage stores the brokerage of change in sch when change is set.
func (s *Service) changeBrokerage(
	ctx context.Context,
	repo Repository,
	booksID int64,
	sch *domain.Schedule,
	change *uuid.UUID,
) error {
	if change == nil {
		return nil
	}

	sch.BrokerageID = *change

	facts, err := s.ledger.AccountFacts(ctx, booksID)
	if err != nil {
		return err
	}

	if err := checkScheduleBrokerage(indexAccounts(facts), *sch); err != nil {
		return err
	}

	_, err = repo.UpdateScheduleBrokerage(ctx, booksID, sch.ID, sch.BrokerageID)

	return err
}

// indexAccounts keys facts by id.
func indexAccounts(facts []Account) map[uuid.UUID]Account {
	out := make(map[uuid.UUID]Account, len(facts))
	for _, a := range facts {
		out[a.ID] = a
	}

	return out
}
