package app

import (
	"bytes"
	"context"
	"fmt"
	"slices"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ingestion/domain"
)

// noteOthers returns the other trades of txID's note that the record confirms with it, nil when
// txID stands alone; a note whose sum differs from the line is match_amount (A273 NM4).
func (s *Service) noteOthers(
	ctx context.Context,
	booksID int64,
	rec *domain.ExternalRecord,
	txID uuid.UUID,
) ([]uuid.UUID, error) {
	ids, sum, err := s.ledger.NoteCash(ctx, booksID, txID, rec.AccountID)
	if err != nil || len(ids) < 2 {
		return nil, err
	}

	if sum != rec.Amount {
		return nil, &LedgerRefusal{
			Code:  "match_amount",
			Field: "transaction_id",
			Message: fmt.Sprintf(
				"the trades of the note sum to %d minor units and the line to %d, a difference of %d",
				sum,
				rec.Amount,
				rec.Amount-sum,
			),
		}
	}

	return slices.DeleteFunc(ids, func(id uuid.UUID) bool { return id == txID }), nil
}

// resolveTrades links the record to the transactions txIDs, whose postings on its account that
// no record confirms sum to the line; another sum is match_amount (A273 NM9).
func (s *Service) resolveTrades(
	ctx context.Context,
	booksID int64,
	rec *domain.ExternalRecord,
	txIDs []uuid.UUID,
) error {
	ids := slices.SortedFunc(slices.Values(txIDs), func(a, b uuid.UUID) int {
		return bytes.Compare(a[:], b[:])
	})
	if len(slices.Compact(slices.Clone(ids))) != len(ids) {
		return &domain.FieldError{Field: "transaction_ids", Message: "repeats a transaction"}
	}

	found, err := s.ledger.UnlinkedPostingsOf(ctx, booksID, rec.AccountID, ids)
	if err != nil {
		return err
	}

	if len(found) != len(ids) {
		return &domain.FieldError{
			Field:   "transaction_ids",
			Message: "must each have a posting on the record's account that no record confirms",
		}
	}

	var sum int64
	for _, p := range found {
		sum += p.Amount
	}

	if sum != rec.Amount {
		return &LedgerRefusal{
			Code:  "match_amount",
			Field: "transaction_ids",
			Message: fmt.Sprintf(
				"the transactions sum to %d minor units and the line to %d, a difference of %d",
				sum,
				rec.Amount,
				rec.Amount-sum,
			),
		}
	}

	return s.linkTrades(ctx, booksID, rec, ids)
}

// linkTrades confirms the transactions ids, ascending, with the record.
func (s *Service) linkTrades(
	ctx context.Context,
	booksID int64,
	rec *domain.ExternalRecord,
	ids []uuid.UUID,
) error {
	conflicts, err := s.ledger.ClearMatched(ctx, booksID, []Match{{
		RecordID:      rec.ID,
		TransactionID: ids[0],
		AccountID:     rec.AccountID,
		Others:        ids[1:],
	}})
	if err != nil {
		return err
	}

	if len(conflicts) > 0 {
		return ErrAlreadyMatched
	}

	if err := s.billMatched(ctx, rec, false); err != nil {
		return err
	}

	rec.State, rec.TransactionID = domain.StateMatched, ids[0]

	return nil
}
