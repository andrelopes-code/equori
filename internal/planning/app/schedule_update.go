package app

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/planning/domain"
)

// ScheduleChange holds the description, the matching settings and the brokerage to change; a nil
// field keeps its value.
type ScheduleChange struct {
	Description *string
	// BrokerageID sets the brokerage a savings schedule funds; uuid.Nil clears it (A278).
	BrokerageID *uuid.UUID
	// StartsOn moves the first date of the schedule earlier (A198).
	StartsOn                           *time.Time
	ToleranceBP, GraceDays, WindowDays *int
}

// Update renames a schedule, ended or not, moves its start earlier and changes its matching
// settings and its brokerage. The matching applies to transactions recorded, corrected or voided afterwards;
// realized occurrences stay.
func (s *Service) Update(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
	in ScheduleChange,
) (domain.Schedule, error) {
	return s.changeSchedule(ctx, booksID, id, func(repo Repository, sch *domain.Schedule) error {
		if in.Description != nil {
			sch.Description = *in.Description
		}

		if in.ToleranceBP != nil {
			sch.ToleranceBP = *in.ToleranceBP
		}

		if in.GraceDays != nil {
			sch.GraceDays = *in.GraceDays
		}

		if in.WindowDays != nil {
			sch.WindowDays = *in.WindowDays
		}

		if err := sch.Validate(); err != nil {
			return err
		}

		if _, err := repo.UpdateScheduleDescription(ctx, booksID, id, sch.Description); err != nil {
			return err
		}

		if _, err := repo.UpdateScheduleMatching(
			ctx,
			booksID,
			id,
			sch.ToleranceBP,
			sch.GraceDays,
			sch.WindowDays,
		); err != nil {
			return err
		}

		if err := s.changeBrokerage(ctx, repo, booksID, sch, in.BrokerageID); err != nil {
			return err
		}

		if in.StartsOn == nil {
			return nil
		}

		return s.moveStart(ctx, repo, booksID, *sch, *in.StartsOn)
	})
}
