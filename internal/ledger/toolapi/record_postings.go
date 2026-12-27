package toolapi

import (
	"context"

	"github.com/andrelopes-code/equori/internal/ledger/app"
	"github.com/andrelopes-code/equori/internal/ledger/domain"
	"github.com/andrelopes-code/equori/internal/platform/money"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// categorized reports an entry between a category and an account of another currency: an income
// or an expense with two amounts, which is not an exchange between two balance accounts.
func (p recordPlan) categorized() bool {
	return p.exchange && (!p.from.IsBalance() || !p.dests[0].account.IsBalance())
}

// recordPostings builds the postings of an entry that no dedicated use case records. A posting
// on an account in a currency other than the base carries its value in the base currency as
// the weight (DM1).
func recordPostings(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in recordTransactionIn,
	p recordPlan,
) ([]domain.Posting, error) {
	if p.categorized() {
		return categorizedPostings(p), nil
	}

	total := money.Money{}

	postings := make([]domain.Posting, len(p.origins), len(p.origins)+len(p.dests))
	for i, o := range p.origins {
		postings[i] = domain.Posting{AccountID: o.account.ID, Amount: o.amount.Neg()}
	}

	for i, d := range p.dests {
		value, err := svc.BaseValue(ctx, booksID, d.amount, in.Date.Time)
		if err != nil {
			return nil, err
		}

		posting := domain.Posting{AccountID: d.account.ID, Amount: d.amount}
		if value.Currency() != d.amount.Currency() {
			posting.Weight = value
		}

		postings = append(postings, posting)

		if i == 0 {
			total = value
		} else if total, err = total.Add(value); err != nil {
			return nil, err
		}
	}

	// The origin leaves what the destinations receive, so the weights add up to zero. An entry with
	// several origins holds the base currency alone (A279 AE2).
	if total.Currency() != p.amount.Currency() {
		postings[0].Weight = total.Neg()
	}

	return postings, nil
}

// categorizedPostings values the side in another currency by the side in the base currency:
// amount is in the currency of the origin and toAmount in the currency of the destination, and
// the category holds the base currency.
func categorizedPostings(p recordPlan) []domain.Posting {
	from := domain.Posting{AccountID: p.from.ID, Amount: p.amount.Neg()}
	to := domain.Posting{AccountID: p.dests[0].account.ID, Amount: p.toAmount}

	if p.from.IsBalance() {
		from.Weight = p.toAmount.Neg()
	} else {
		to.Weight = p.amount
	}

	return []domain.Posting{from, to}
}

// planOrigins reads where the money comes from, one account or the parts of sources, and the
// amount in its currency.
func planOrigins(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in recordTransactionIn,
	p *recordPlan,
) error {
	if len(in.Sources) > 0 {
		return planSources(ctx, svc, booksID, in, p)
	}

	id, err := requiredID(in.FromAccountID, "from_account_id")
	if err != nil {
		return err
	}

	if p.from, err = svc.Account(ctx, booksID, id); err != nil {
		return err
	}

	if p.amount, err = planAmount(ctx, svc, in, p.from.Instrument); err != nil {
		return err
	}

	p.origins = []entryPart{{account: p.from, amount: p.amount}}

	return nil
}

// planSources reads an entry with several origins, all in the base currency (A279 AE1, AE2).
func planSources(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in recordTransactionIn,
	p *recordPlan,
) error {
	if in.FromAccountID != "" || in.Installments != 0 || in.OriginalAmount != "" ||
		in.ToAmount != "" || in.Fee != "" || in.FeeCategoryID != "" {
		return tool.InvalidArgument("sources", "cannot be combined with from_account_id, "+
			"installments, original_amount, to_amount, fee or fee_category_id")
	}

	settings, err := svc.Settings(ctx, booksID)
	if err != nil {
		return err
	}

	if p.amount, err = planAmount(ctx, svc, in, settings.BaseCurrency); err != nil {
		return err
	}

	inputs := make([]partInput, len(in.Sources))
	for i, s := range in.Sources {
		inputs[i] = partInput{"from_account_id", s.FromAccountID, s.Amount}
	}

	if p.origins, err = planParts(
		ctx,
		svc,
		booksID,
		"sources",
		inputs,
		p.amount,
	); err != nil {
		return err
	}

	p.from = p.origins[0].account

	return checkSourcesCurrency(in, *p, p.origins)
}

// checkSourcesCurrency refuses a part of an entry with sources outside the base currency, the
// currency of its amount: several origins and destinations have no single rate to balance on.
func checkSourcesCurrency(in recordTransactionIn, p recordPlan, parts []entryPart) error {
	if len(in.Sources) == 0 || allIn(p.amount.Currency(), parts) {
		return nil
	}

	return tool.InvalidArgument("sources", "takes accounts in the base currency only")
}

func planAmount(
	ctx context.Context,
	svc *app.Service,
	in recordTransactionIn,
	currency money.Currency,
) (money.Money, error) {
	unit, err := svc.AmountOf(ctx, 0, currency)
	if err != nil {
		return money.Money{}, err
	}

	return tool.ParsePositive("amount", in.Amount, unit)
}
