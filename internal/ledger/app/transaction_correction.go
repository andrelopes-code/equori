package app

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ledger/domain"
	"github.com/andrelopes-code/equori/internal/platform/outbox"
)

// correctIn is CorrectTransaction inside the database transaction of r.
func (s *Service) correctIn(
	ctx context.Context,
	r Repository,
	booksID int64,
	id uuid.UUID,
	expectedVersion int,
	next domain.Transaction,
	reason string,
) (domain.Transaction, error) {
	prev, err := r.LockTransaction(ctx, booksID, id)
	if err != nil {
		return domain.Transaction{}, err
	}

	// A change of the description, payee or tags keeps every posting row, so a trade, an income
	// and a reconciled transaction take it too (A276 TD1).
	if prev.KeepsEntries(next) {
		return s.correctDetails(ctx, r, prev, next, expectedVersion, reason)
	}

	return s.correctBesides(ctx, r, booksID, id, expectedVersion, next, reason, []uuid.UUID{id})
}

// correctDetails stores the description, payee and tags of next as the version after prev.
func (s *Service) correctDetails(
	ctx context.Context,
	r Repository,
	prev, next domain.Transaction,
	expectedVersion int,
	reason string,
) (domain.Transaction, error) {
	corrected, err := prev.CorrectDetails(next, expectedVersion)
	if err != nil {
		return domain.Transaction{}, err
	}

	if err := r.ReplaceCategoryPostings(ctx, prev, corrected, reason); err != nil {
		return domain.Transaction{}, err
	}

	accounts, err := s.references(ctx, r, prev)
	if err != nil {
		return domain.Transaction{}, err
	}

	return s.publishCorrected(ctx, r, prev.BooksID, prev.ID, prev, accounts)
}

// correctBesides is correctIn for a transaction rebuilt with the trades of rebuilt: a sale among
// them does not block the change, since it is rebuilt after it (A274 TC7).
func (s *Service) correctBesides(
	ctx context.Context,
	r Repository,
	booksID int64,
	id uuid.UUID,
	expectedVersion int,
	next domain.Transaction,
	reason string,
	rebuilt []uuid.UUID,
) (domain.Transaction, error) {
	prev, err := r.LockTransaction(ctx, booksID, id)
	if err != nil {
		return domain.Transaction{}, err
	}

	// A corporate action is voided and recorded again (A228 IO27).
	if prev.CorporateAction != nil {
		return domain.Transaction{}, ErrInvestmentTransaction
	}

	// A trade or an income is corrected only through its order (A227 IC1).
	if (prev.Trade == nil) != (next.Trade == nil) || (prev.Income == nil) != (next.Income == nil) {
		return domain.Transaction{}, ErrInvestmentTransaction
	}

	if err := checkLaterSales(
		ctx,
		r,
		booksID,
		prev.Date,
		prev.Postings,
		rebuilt,
		true,
	); err != nil {
		return domain.Transaction{}, err
	}

	next.ID, next.BooksID = id, booksID
	if next.BalancingCurrency == "" {
		next.BalancingCurrency = prev.BalancingCurrency
	}

	accounts, err := s.references(ctx, r, next)
	if err != nil {
		return domain.Transaction{}, err
	}

	if err := s.addAccounts(ctx, r, booksID, accounts, prev); err != nil {
		return domain.Transaction{}, err
	}

	err = s.applyCorrection(ctx, r, prev, next, expectedVersion, accounts, reason, rebuilt)
	if err != nil {
		return domain.Transaction{}, err
	}

	return s.publishCorrected(ctx, r, booksID, id, prev, accounts)
}

// applyCorrection stores next as the version after prev.
func (s *Service) applyCorrection(
	ctx context.Context,
	r Repository,
	prev, next domain.Transaction,
	expectedVersion int,
	accounts map[uuid.UUID]domain.Account,
	reason string,
	rebuilt []uuid.UUID,
) error {
	var corrected domain.Transaction

	var err error
	switch {
	case prev.HasReconciled() && prev.KeepsAccountSide(next, accounts):
		// The account side keeps its rows and its status (A281 TD5).
		corrected, err = prev.CorrectCategories(next, expectedVersion, accounts)
	case prev.HasInstallments():
		// The postings keep their rows: the plan and the statements stay as they are.
		corrected, err = prev.CorrectDetails(next, expectedVersion)
	default:
		_, err = s.correct(ctx, r, prev, next, expectedVersion, accounts, reason, rebuilt)
		return err
	}

	if err != nil {
		return err
	}

	return r.ReplaceCategoryPostings(ctx, prev, corrected, reason)
}

// publishCorrected reloads the stored transaction and publishes its correction.
func (s *Service) publishCorrected(
	ctx context.Context,
	r Repository,
	booksID int64,
	id uuid.UUID,
	prev domain.Transaction,
	accounts map[uuid.UUID]domain.Account,
) (domain.Transaction, error) {
	// The stored postings carry the ids the database assigned.
	corrected, err := r.Transaction(ctx, booksID, id)
	if err != nil {
		return domain.Transaction{}, err
	}

	return corrected, r.Publish(ctx, outbox.Event{
		Type: EventTransactionCorrected, BooksID: booksID, AggregateID: id.String(),
		Payload: func() TransactionEvent {
			e := newTransactionEvent(corrected, accounts, prev)
			e.PreviousDate = prev.Date.Format(time.DateOnly)
			e.CategoriesChanged = domain.CategoriesChanged(prev, corrected, accounts)

			return e
		}(),
	})
}

// correct validates, bills and stores next as the version after prev; a sale among rebuilt does
// not block it.
func (s *Service) correct(
	ctx context.Context,
	r Repository,
	prev, next domain.Transaction,
	expectedVersion int,
	accounts map[uuid.UUID]domain.Account,
	reason string,
	rebuilt []uuid.UUID,
) (domain.Transaction, error) {
	corrected, err := prev.Correct(next, expectedVersion, accounts)
	if err != nil {
		return domain.Transaction{}, err
	}

	if err := checkLaterSales(
		ctx,
		r,
		prev.BooksID,
		corrected.Date,
		corrected.Postings,
		rebuilt,
		true,
	); err != nil {
		return domain.Transaction{}, err
	}

	if err := s.bill(ctx, r, &corrected); err != nil {
		return domain.Transaction{}, err
	}

	return corrected, r.ReplaceTransaction(ctx, prev, corrected, reason)
}

// voidIn is VoidTransaction inside the database transaction of r.
func (s *Service) voidIn(
	ctx context.Context,
	r Repository,
	booksID int64,
	id uuid.UUID,
	reason string,
) error {
	prev, err := r.LockTransaction(ctx, booksID, id)
	if err != nil {
		return err
	}

	if err := checkLaterSales(
		ctx, r, booksID, prev.Date, prev.Postings, []uuid.UUID{id}, true,
	); err != nil {
		return err
	}

	voided, err := prev.Void(s.clock.Now(), reason)
	if err != nil {
		return err
	}

	if err := r.VoidTransaction(ctx, voided); err != nil {
		return err
	}

	accounts, err := r.Accounts(ctx, booksID, postingAccounts(prev))
	if err != nil {
		return err
	}

	return r.Publish(ctx, outbox.Event{
		Type: EventTransactionVoided, BooksID: booksID, AggregateID: id.String(),
		Payload: newTransactionEvent(voided, accounts),
	})
}
