package app

import (
	"context"
	"slices"
	"strings"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ledger/domain"
	"github.com/andrelopes-code/equori/internal/platform/money"
)

const costsReason = "costs of the brokerage note"

// CorrectTrade stores the trade built from o as the next version of the trade id (A227).
func (s *Service) CorrectTrade(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
	expectedVersion int,
	o domain.TradeOrder,
	reason string,
) (domain.Transaction, error) {
	if err := requireReason(reason); err != nil {
		return domain.Transaction{}, err
	}

	var corrected domain.Transaction
	err := s.repo.InTx(ctx, func(r Repository) error {
		var err error
		corrected, err = s.correctTradeIn(
			ctx, r, booksID, id, expectedVersion, o, reason, []uuid.UUID{id},
		)

		return err
	})

	return corrected, err
}

// correctTradeIn stores the trade built from o as the next version of the trade id inside the
// transaction of r; a sale among rebuilt does not block it.
func (s *Service) correctTradeIn(
	ctx context.Context,
	r Repository,
	booksID int64,
	id uuid.UUID,
	expectedVersion int,
	o domain.TradeOrder,
	reason string,
	rebuilt []uuid.UUID,
) (domain.Transaction, error) {
	prev, err := r.LockTransaction(ctx, booksID, id)
	if err != nil {
		return domain.Transaction{}, err
	}

	if prev.Trade == nil {
		return domain.Transaction{}, ErrNotFound
	}

	base, err := baseCurrency(ctx, r, booksID)
	if err != nil {
		return domain.Transaction{}, err
	}

	security, cash, err := s.resolveTrade(ctx, r, booksID, &o, base)
	if err != nil {
		return domain.Transaction{}, err
	}

	o.NoteID = prev.Trade.NoteID

	next, err := s.buildTrade(ctx, r, booksID, o, security, cash, base, id)
	if err != nil {
		return domain.Transaction{}, err
	}

	return s.correctBesides(
		ctx,
		r,
		booksID,
		id,
		expectedVersion,
		keptBy(prev, next),
		reason,
		rebuilt,
	)
}

// CorrectIncome stores the income built from o as the next version of the income id (A227).
func (s *Service) CorrectIncome(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
	expectedVersion int,
	o domain.IncomeOrder,
	reason string,
) (domain.Transaction, error) {
	if err := requireReason(reason); err != nil {
		return domain.Transaction{}, err
	}

	var corrected domain.Transaction
	err := s.repo.InTx(ctx, func(r Repository) error {
		prev, err := r.LockTransaction(ctx, booksID, id)
		if err != nil {
			return err
		}

		if prev.Income == nil {
			return ErrNotFound
		}

		next, err := s.buildIncome(ctx, r, booksID, o)
		if err != nil {
			return err
		}

		corrected, err = s.correctIn(
			ctx,
			r,
			booksID,
			id,
			expectedVersion,
			keptBy(prev, next),
			reason,
		)

		return err
	})

	return corrected, err
}

func requireReason(reason string) error {
	if strings.TrimSpace(reason) == "" {
		return fieldErr("reason", "is required", domain.ErrValidation)
	}

	return nil
}

// keptBy returns next with the payee, tags and links of prev, which the order does not name.
func keptBy(prev, next domain.Transaction) domain.Transaction {
	next.PayeeID, next.Tags, next.Links = prev.PayeeID, prev.Tags, prev.Links
	if next.Links == nil {
		// correctTo keeps the links of prev only for a nil list; an empty one clears them.
		next.Links = []domain.Link{}
	}

	return next
}

// SetTradeCosts stores fees and taxes as the costs of the brokerage note of the trade id: fees
// split over the gross of every trade of the note, taxes over the gross of its sales, each trade a
// new version (A274 TC5 to TC8). A trade recorded alone takes the whole costs. The result lists
// the buys first, then the sales.
func (s *Service) SetTradeCosts(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
	fees money.Money,
	taxes *money.Money,
) ([]domain.Transaction, error) {
	var corrected []domain.Transaction
	err := s.repo.InTx(ctx, func(r Repository) error {
		group, err := lockNote(ctx, r, booksID, id)
		if err != nil {
			return err
		}

		orders, err := s.costedOrders(ctx, r, booksID, group, fees, taxes)
		if err != nil {
			return err
		}

		rebuilt := make([]uuid.UUID, len(group))
		for i, t := range group {
			rebuilt[i] = t.ID
		}

		corrected = make([]domain.Transaction, len(group))
		for i, prev := range group {
			corrected[i], err = s.correctTradeIn(
				ctx, r, booksID, prev.ID, prev.Version, orders[i], costsReason, rebuilt,
			)
			if err != nil {
				return err
			}
		}

		return nil
	})

	return corrected, err
}

// lockNote locks the trade id and the other trades of its note not voided, and returns them buys
// first, then sales, each side in recording order.
func lockNote(
	ctx context.Context,
	r Repository,
	booksID int64,
	id uuid.UUID,
) ([]domain.Transaction, error) {
	first, err := r.LockTransaction(ctx, booksID, id)
	if err != nil {
		return nil, err
	}

	if first.Trade == nil || first.VoidedAt != nil {
		return nil, ErrNotFound
	}

	ids := []uuid.UUID{id}
	if first.Trade.NoteID != uuid.Nil {
		ids, err = r.NoteTradeIDs(ctx, booksID, first.Trade.NoteID)
		if err != nil {
			return nil, err
		}
	}

	group := make([]domain.Transaction, len(ids))
	for i, tradeID := range ids {
		if group[i], err = r.LockTransaction(ctx, booksID, tradeID); err != nil {
			return nil, err
		}
	}

	slices.SortStableFunc(group, func(a, b domain.Transaction) int {
		return sideRank(a.Trade.Side) - sideRank(b.Trade.Side)
	})

	return group, nil
}

func sideRank(side domain.Side) int {
	if side == domain.SideSell {
		return 1
	}

	return 0
}

// costedOrders rebuilds the order of each trade of group with its share of fees and taxes.
func (s *Service) costedOrders(
	ctx context.Context,
	r Repository,
	booksID int64,
	group []domain.Transaction,
	fees money.Money,
	taxes *money.Money,
) ([]domain.TradeOrder, error) {
	cashID := group[0].Trade.CashAccountID

	cashAccount, err := loadAccount(ctx, r, booksID, cashID, "cash_account_id")
	if err != nil {
		return nil, err
	}

	grosses := make([]int64, len(group))
	saleGrosses := make([]int64, len(group))

	for i, t := range group {
		grosses[i] = t.Trade.Gross.Amount()
		if t.Trade.Side == domain.SideSell {
			saleGrosses[i] = t.Trade.Gross.Amount()
		}
	}

	feeShares, err := noteShares("fees", &fees, cashAccount.Instrument, grosses)
	if err != nil {
		return nil, err
	}

	taxShares, err := noteShares("taxes", taxes, cashAccount.Instrument, saleGrosses)
	if err != nil {
		return nil, err
	}

	// The realized result accounts tell the taxes posting of a sale apart from its other postings.
	accts, err := s.tradeAccounts(ctx, r, booksID, uuid.Nil, "taxes_category_id")
	if err != nil {
		return nil, err
	}

	orders := make([]domain.TradeOrder, len(group))
	for i, t := range group {
		orders[i] = storedOrder(t, accts)
		orders[i].Fees, orders[i].Taxes = &feeShares[i], &taxShares[i]
	}

	return orders, nil
}

// storedOrder returns the order that recorded t, without costs and without the mark.
func storedOrder(t domain.Transaction, accts domain.TradeAccounts) domain.TradeOrder {
	settlement := t.Date

	for _, p := range t.Postings {
		if p.AccountID == t.Trade.CashAccountID && p.SettledOn != nil {
			settlement = *p.SettledOn
		}
	}

	return domain.TradeOrder{
		AccountID:       t.Trade.AccountID,
		CashAccountID:   t.Trade.CashAccountID,
		TaxesCategoryID: taxesCategoryOf(t, accts),
		Side:            t.Trade.Side,
		Date:            t.Date,
		SettlementDate:  &settlement,
		Quantity:        t.Trade.Quantity,
		UnitPrice:       t.Trade.UnitPrice,
		ExchangeRate:    t.Trade.ExchangeRate,
		Description:     t.Description,
	}
}

// taxesCategoryOf returns the account of the taxes posting of a sale with taxes: the posting that
// is neither the cash, the security nor a realized result (the postings BuildTrade adds). The
// system taxes account is the default, so it returns uuid.Nil.
func taxesCategoryOf(t domain.Transaction, accts domain.TradeAccounts) uuid.UUID {
	if t.Trade.Side != domain.SideSell || t.Trade.Taxes.IsZero() {
		return uuid.Nil
	}

	for _, p := range t.Postings {
		switch p.AccountID {
		case t.Trade.CashAccountID, t.Trade.AccountID, accts.RealizedGains, accts.RealizedLosses,
			accts.Taxes:
			continue
		}

		return p.AccountID
	}

	return uuid.Nil
}
