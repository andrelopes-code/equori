package app

import (
	"context"
	"fmt"
	"slices"
	"time"

	"github.com/andrelopes-code/equori/internal/platform/money"
	"github.com/andrelopes-code/equori/internal/platform/page"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ledger/domain"
)

// Statements lists a card's statements within [from, to]; nil bounds are open. Pages are
// cut in memory: each summary carries the unpaid amount of the previous statement, so
// every statement of the card is summarized anyway. A zero Limit returns every statement.
func (s *Service) Statements(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
	from, to *domain.ReferenceMonth,
	p page.Request[StatementKey],
) ([]StatementView, *StatementKey, domain.Account, error) {
	a, err := s.card(ctx, booksID, accountID)
	if err != nil {
		return nil, nil, domain.Account{}, err
	}

	all, err := s.statementSummaries(ctx, s.repo, booksID, accountID)
	if err != nil {
		return nil, nil, domain.Account{}, err
	}

	out := make([]StatementView, 0, len(all))
	for _, v := range all {
		ref := v.Input.Reference
		if (from != nil && ref.Compare(*from) < 0) || (to != nil && ref.Compare(*to) > 0) ||
			(p.After != nil && ref.String() <= p.After.Reference) {
			continue
		}

		out = append(out, v)
	}

	if p.Limit == 0 || len(out) <= p.Limit {
		return out, nil, a, nil
	}

	out = out[:p.Limit]

	return out, &StatementKey{Reference: out[len(out)-1].Input.Reference.String()}, a, nil
}

func (s *Service) Statement(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
) (StatementView, domain.Account, []StatementPosting, error) {
	accountID, err := s.repo.StatementAccount(ctx, booksID, id)
	if err != nil {
		return StatementView{}, domain.Account{}, nil, err
	}

	views, _, a, err := s.Statements(
		ctx,
		booksID,
		accountID,
		nil,
		nil,
		page.Request[StatementKey]{},
	)
	if err != nil {
		return StatementView{}, domain.Account{}, nil, err
	}

	postings, err := s.repo.StatementPostings(ctx, booksID, id)
	if err != nil {
		return StatementView{}, domain.Account{}, nil, err
	}

	for _, v := range views {
		if v.ID != id {
			continue
		}

		for i, p := range postings {
			postings[i].Provisional = domain.Provisional(
				p.Basis,
				p.Date,
				v.Input.Closing,
				v.Reconciled,
				p.Installment != nil,
			)
		}

		v.Explanation = s.explain(ctx, v, postings)

		return v, a, postings, nil
	}

	return StatementView{}, domain.Account{}, nil, ErrNotFound
}

// explain searches the provisional postings of a closed, unreconciled statement for the ones
// that close its difference with the institution's total (A137).
func (s *Service) explain(
	ctx context.Context,
	v StatementView,
	postings []StatementPosting,
) domain.DifferenceExplanation {
	if v.Fact == nil || v.Reconciled || s.clock.Today(ctx).Before(v.Input.Closing) {
		return domain.DifferenceExplanation{}
	}

	// A transaction moves whole: its provisional postings on the statement are one candidate.
	var candidates []domain.DifferenceCandidate
	for _, p := range postings {
		if !p.Provisional || p.CardRole == domain.RolePayment {
			continue
		}

		i := slices.IndexFunc(
			candidates,
			func(c domain.DifferenceCandidate) bool { return c.TransactionID == p.TransactionID },
		)
		if i < 0 {
			candidates = append(
				candidates,
				domain.DifferenceCandidate{TransactionID: p.TransactionID, Date: p.Date},
			)
			i = len(candidates) - 1
		}

		candidates[i].Amount += p.Amount
	}

	return domain.ExplainDifference(v.Summary.AmountDue-v.Fact.Total, len(postings), candidates)
}

// statementView loads a statement with its derived summary inside r.
func (s *Service) statementView(
	ctx context.Context,
	r Repository,
	booksID int64,
	statementID uuid.UUID,
) (StatementView, domain.Account, error) {
	accountID, err := r.StatementAccount(ctx, booksID, statementID)
	if err != nil {
		return StatementView{}, domain.Account{}, err
	}

	card, err := r.Account(ctx, booksID, accountID)
	if err != nil {
		return StatementView{}, domain.Account{}, err
	}

	views, err := s.statementSummaries(ctx, r, booksID, accountID)
	if err != nil {
		return StatementView{}, domain.Account{}, err
	}

	for _, v := range views {
		if v.ID == statementID {
			return v, card, nil
		}
	}

	return StatementView{}, domain.Account{}, ErrNotFound
}

// PayStatement moves amount from a balance account to the card (M08); the payment is billed
// on the statement of its date's cycle and settles the statement (A89).
func (s *Service) PayStatement(
	ctx context.Context,
	booksID int64,
	statementID uuid.UUID,
	date time.Time,
	from uuid.UUID,
	amount money.Money,
) (domain.Transaction, error) {
	var created domain.Transaction
	err := s.repo.InTx(ctx, func(r Repository) error {
		v, card, err := s.statementView(ctx, r, booksID, statementID)
		if err != nil {
			return err
		}

		if amount.Amount() <= 0 {
			return validationError("amount", "must be positive")
		}

		ref := v.Input.Reference

		w, err := s.writerFor(ctx, booksID)
		if err != nil {
			return err
		}

		created, err = s.insert(ctx, r, domain.Transaction{
			BooksID:     booksID,
			Date:        date,
			Description: fmt.Sprintf(w.StatementPayment, ref.String()),
			Postings: []domain.Posting{
				{AccountID: card.ID, Amount: amount, CardRole: domain.RolePayment},
				{AccountID: from, Amount: amount.Neg()},
			},
		})

		return err
	})

	return created, err
}

// Commitment is the sum of installments billed on the statement of month that has not closed yet.
func (s *Service) Commitment(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
	month domain.ReferenceMonth,
) (money.Money, error) {
	return s.installments(ctx, booksID, accountID, month, s.clock.Today(ctx))
}

// Installments is the sum of installments billed on the statement of month, closed or not.
func (s *Service) Installments(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
	month domain.ReferenceMonth,
) (money.Money, error) {
	return s.installments(ctx, booksID, accountID, month, time.Time{})
}

// installments sums the installments of statement month when it closes after closingAfter; the
// zero time takes every statement.
func (s *Service) installments(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
	month domain.ReferenceMonth,
	closingAfter time.Time,
) (money.Money, error) {
	a, err := s.card(ctx, booksID, accountID)
	if err != nil {
		return money.Money{}, err
	}

	total, err := s.repo.CommittedInstallments(ctx, booksID, accountID, month, closingAfter)
	if err != nil {
		return money.Money{}, err
	}

	return money.New(total, a.Instrument)
}

// PriorInstallment is one charge of PriorInstallments on the purchase TransactionID: installment
// Number of Count, or the charge of an anticipation when Number is zero. Amount is in minor units
// of the card's currency.
type PriorInstallment struct {
	TransactionID uuid.UUID
	Description   string
	Number, Count int
	Amount        int64
}

// PriorInstallments returns the installments billed on the statement of month of purchases
// booked before month, one per charge: the accrual view counted them in an earlier month (budget
// plan amendment A129).
func (s *Service) PriorInstallments(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
	month domain.ReferenceMonth,
) ([]PriorInstallment, error) {
	if _, err := s.card(ctx, booksID, accountID); err != nil {
		return nil, err
	}

	return s.repo.PriorInstallments(ctx, booksID, accountID, month)
}
