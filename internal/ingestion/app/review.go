package app

import (
	"context"
	"errors"
	"slices"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ingestion/domain"
	"github.com/andrelopes-code/equori/internal/platform/money"
	"github.com/andrelopes-code/equori/internal/platform/page"
)

var ErrRecordResolved = errors.New("the record does not need review")

// ErrGroupChanged: the lines of a group no longer confirm their entry (A169).
var ErrGroupChanged = errors.New("the group of lines changed since the review")

// ErrRecordNotDiscarded: only a discarded record can be reopened (A140).
var ErrRecordNotDiscarded = errors.New("the record is not discarded")

type RecordKey struct {
	ID uuid.UUID `json:"ri"`
}

const (
	ActionMatch   = "match"
	ActionCreate  = "create"
	ActionDiscard = "discard"
)

// Records lists a batch's records in file order; state filters them when not empty.
func (s *Service) Records(
	ctx context.Context,
	booksID int64,
	batchID uuid.UUID,
	state domain.RecordState,
	p page.Request[RecordKey],
) ([]domain.ExternalRecord, *RecordKey, domain.Batch, error) {
	b, err := s.repo.Batch(ctx, booksID, batchID)
	if err != nil {
		return nil, nil, domain.Batch{}, err
	}

	recs, next, err := s.repo.Records(ctx, booksID, batchID, state, p)
	if err != nil {
		return nil, nil, domain.Batch{}, err
	}

	for i := range recs {
		if err := s.refreshReview(ctx, &recs[i], currencyOf(b)); err != nil {
			return nil, nil, domain.Batch{}, err
		}
	}

	return recs, next, b, nil
}

// Resolve settles a record that needs review with the owner's choice (chapter 4, 4.3.3,
// ResolveMatch) and moves it between the batch counts.
// Record returns one of the book's external records.
func (s *Service) Record(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
) (domain.ExternalRecord, error) {
	rec, err := s.repo.Record(ctx, booksID, id)
	if err != nil {
		return domain.ExternalRecord{}, err
	}

	b, err := s.repo.Batch(ctx, booksID, rec.BatchID)
	if err != nil {
		return domain.ExternalRecord{}, err
	}

	return rec, s.refreshReview(ctx, &rec, currencyOf(b))
}

func (s *Service) Resolve(
	ctx context.Context,
	booksID int64,
	recordID uuid.UUID,
	action string,
	txID uuid.UUID,
	txIDs []uuid.UUID,
) (domain.ExternalRecord, domain.Batch, error) {
	if action != ActionMatch && action != ActionCreate && action != ActionDiscard {
		return domain.ExternalRecord{}, domain.Batch{}, &domain.FieldError{
			Field:   "action",
			Message: "must be match, create or discard",
		}
	}

	found, err := s.repo.Record(ctx, booksID, recordID)
	if err != nil {
		return domain.ExternalRecord{}, domain.Batch{}, err
	}

	unlock, err := s.repo.LockAccountImports(ctx, found.AccountID)
	if err != nil {
		return domain.ExternalRecord{}, domain.Batch{}, err
	}
	defer unlock()

	rec, err := s.repo.Record(ctx, booksID, recordID)
	if err != nil {
		return domain.ExternalRecord{}, domain.Batch{}, err
	}

	if rec.State != domain.StateNeedsReview {
		return domain.ExternalRecord{}, domain.Batch{}, ErrRecordResolved
	}

	b, err := s.repo.Batch(ctx, booksID, rec.BatchID)
	if err != nil {
		return domain.ExternalRecord{}, domain.Batch{}, err
	}

	if rec.ReviewReason == domain.ReviewGroup {
		return s.resolveGroup(ctx, booksID, rec, b, action, txID)
	}

	if err := s.keepStoredCandidates(ctx, &rec, currencyOf(b)); err != nil {
		return domain.ExternalRecord{}, domain.Batch{}, err
	}

	if err := s.applyAction(ctx, booksID, &rec, currencyOf(b), action, txID, txIDs); err != nil {
		return domain.ExternalRecord{}, domain.Batch{}, err
	}

	rec.Candidates = nil
	if err := s.repo.ResolveRecord(ctx, rec); err != nil {
		return domain.ExternalRecord{}, domain.Batch{}, err
	}

	return rec, b, nil
}

func (s *Service) applyAction(
	ctx context.Context,
	booksID int64,
	rec *domain.ExternalRecord,
	currency money.Currency,
	action string,
	txID uuid.UUID,
	txIDs []uuid.UUID,
) error {
	switch {
	case action == ActionMatch && len(txIDs) > 0:
		return s.resolveTrades(ctx, booksID, rec, txIDs)
	case action == ActionMatch && rec.ReviewReason == domain.ReviewUnlinkedTrades:
		return s.resolveTrades(ctx, booksID, rec, []uuid.UUID{txID})
	}

	switch action {
	case ActionMatch:
		if err := s.resolveMatch(ctx, booksID, rec, txID); err != nil {
			return err
		}
	case ActionCreate:
		if err := s.resolveCreate(ctx, booksID, rec, currency); err != nil {
			return err
		}
	case ActionDiscard:
		rec.State = domain.StateDiscarded
	}

	return nil
}

func (s *Service) keepStoredCandidates(
	ctx context.Context,
	rec *domain.ExternalRecord,
	currency money.Currency,
) error {
	// The candidates stored at import stay accepted, so a choice the ledger now refuses (a voided
	// or reconciled entry) is refused by its own rule. A review transfer keeps only the
	// counterparts at read time (A219 rule 2).
	stored := rec.Candidates
	if err := s.refreshCandidates(ctx, rec, currency); err != nil {
		return err
	}

	if rec.ReviewReason != domain.ReviewTransfer {
		for _, id := range stored {
			if !slices.Contains(rec.Candidates, id) {
				rec.Candidates = append(rec.Candidates, id)
			}
		}
	}

	return nil
}

func (s *Service) resolveMatch(
	ctx context.Context,
	booksID int64,
	rec *domain.ExternalRecord,
	txID uuid.UUID,
) error {
	if !slices.Contains(rec.Candidates, txID) {
		return &domain.FieldError{
			Field:   "transaction_id",
			Message: "must be one of the record's candidates",
		}
	}

	if rec.ReviewReason == domain.ReviewTransfer {
		return s.resolveTransfer(ctx, booksID, rec, txID)
	}

	others, err := s.noteOthers(ctx, booksID, rec, txID)
	if err != nil {
		return err
	}

	// A101: the institution's amount and date win on one posting; a note keeps its trades (A273).
	if others == nil {
		if err := s.confirmLine(ctx, booksID, rec, txID); err != nil {
			return err
		}
	}

	conflicts, err := s.ledger.ClearMatched(
		ctx,
		booksID,
		[]Match{{RecordID: rec.ID, TransactionID: txID, AccountID: rec.AccountID, Others: others}},
	)
	if err != nil {
		return err
	}

	if len(conflicts) > 0 {
		return ErrAlreadyMatched
	}

	// A136: the line's bill places the posting, as an automatic match does.
	if err := s.billMatched(ctx, rec, false); err != nil {
		return err
	}

	rec.State, rec.TransactionID = domain.StateMatched, txID

	return nil
}

// confirmLine corrects the transaction txID to the amount and date of rec (A101); an investment
// order whose cash differs from the line is match_amount (A274 TC16).
func (s *Service) confirmLine(
	ctx context.Context,
	booksID int64,
	rec *domain.ExternalRecord,
	txID uuid.UUID,
) error {
	err := s.ledger.ConfirmLine(ctx, booksID, txID, rec.AccountID, rec.Amount, rec.Date)
	if errors.Is(err, ErrLineAmount) {
		return &LedgerRefusal{
			Code:    "match_amount",
			Field:   "transaction_id",
			Message: "the line differs from the cash of the investment order; correct its costs, then match",
		}
	}

	return err
}

func (s *Service) resolveTransfer(
	ctx context.Context,
	booksID int64,
	rec *domain.ExternalRecord,
	txID uuid.UUID,
) error {
	if _, err := s.ledger.PairLine(
		ctx,
		booksID,
		txID,
		rec.AccountID,
		rec.ID,
	); errors.Is(
		err,
		ErrNotPairable,
	) {
		return &domain.FieldError{
			Field:   "transaction_id",
			Message: "cannot become the transfer of the line",
		}
	} else if err != nil {
		return err
	}

	rec.State, rec.TransactionID = domain.StateMatched, txID

	return nil
}

func (s *Service) resolveCreate(
	ctx context.Context,
	booksID int64,
	rec *domain.ExternalRecord,
	currency money.Currency,
) error {
	line := Line{
		AccountID:   rec.AccountID,
		Currency:    currency,
		Date:        rec.Date,
		Amount:      rec.Amount,
		Description: truncate(rec.Description),
	}

	ids, err := s.ledger.RecordImported(ctx, booksID, []NewLine{{RecordID: rec.ID, Line: line}})
	if errors.Is(err, ErrLineRejected) {
		return &domain.FieldError{Field: "action", Message: err.Error()}
	}

	if err != nil {
		return err
	}

	rec.State, rec.TransactionID = domain.StateCreated, ids[0]

	return nil
}

// Resolution is one item of ResolveMany; TransactionIDs is the alternative to TransactionID
// of a match that confirms several transactions (A273 NM9).
type Resolution struct {
	RecordID       uuid.UUID
	Action         string
	TransactionID  uuid.UUID
	TransactionIDs []uuid.UUID
}

// ResolveMany settles each record as Resolve does, in request order (A201). errs[i] is the
// error of item i; the error return refuses the request before any item runs.
func (s *Service) ResolveMany(
	ctx context.Context,
	booksID int64,
	items []Resolution,
) ([]error, error) {
	seen := make(map[uuid.UUID]bool, len(items))
	for _, it := range items {
		if seen[it.RecordID] {
			return nil, &domain.FieldError{Field: "items", Message: "repeats a record"}
		}

		seen[it.RecordID] = true
	}

	errs := make([]error, len(items))
	for i, it := range items {
		_, _, errs[i] = s.Resolve(
			ctx,
			booksID,
			it.RecordID,
			it.Action,
			it.TransactionID,
			it.TransactionIDs,
		)
	}

	return errs, nil
}

// Unconfirmed lists the account's entries that neither an institution line nor an institution
// balance confirmed, expected within its feed and more than MatchHardLimit days before the
// feed's end, oldest first (A103, A133).
func (s *Service) Unconfirmed(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
) ([]domain.LedgerPosting, money.Currency, error) {
	target, err := s.ledger.ImportTarget(ctx, booksID, accountID)
	if err != nil {
		return nil, "", err
	}

	feed, err := s.repo.AccountFeed(ctx, booksID, accountID)
	if err != nil || feed.From == nil || feed.To == nil {
		return nil, target.Currency, err
	}

	to := feed.To.AddDate(0, 0, -domain.MatchHardLimit-1)
	if to.Before(*feed.From) {
		return nil, target.Currency, nil
	}

	ps, err := s.ledger.UnconfirmedPostings(ctx, booksID, accountID, *feed.From, to)

	return ps, target.Currency, err
}
