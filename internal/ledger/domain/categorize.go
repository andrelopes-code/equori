package domain

import (
	"errors"
	"fmt"
	"slices"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/platform/money"
)

// CategoryState classifies a transaction by its category postings (P5 amendment A17).
type CategoryState string

const (
	CategoryNone          CategoryState = "none"
	CategoryUncategorized CategoryState = "uncategorized"
	CategoryCategorized   CategoryState = "categorized"
)

const maxCategoryParts = 50

var ErrNotCategorizable = errors.New("transaction has no category postings")

// IsCategory reports whether postings on a are category postings.
func (a Account) IsCategory() bool { return a.Class == ClassIncome || a.Class == ClassExpense }

func (a Account) isUncategorized() bool {
	return a.SystemRole == RoleUncategorizedExpense || a.SystemRole == RoleUncategorizedIncome
}

func (t Transaction) CategoryState(accounts map[uuid.UUID]Account) CategoryState {
	state := CategoryNone
	for _, p := range t.Postings {
		a := accounts[p.AccountID]
		switch {
		case !a.IsCategory():
		case !a.isUncategorized():
			return CategoryCategorized
		default:
			state = CategoryUncategorized
		}
	}

	return state
}

// CategoryPart is one category posting of a categorization, signed like the posting.
type CategoryPart struct {
	AccountID uuid.UUID
	Amount    money.Money
	Memo      string
}

// Categorization changes the category side of a transaction (P5 amendment A18).
type Categorization struct {
	ExpectedVersion int
	Parts           []CategoryPart // nil keeps the category postings
	PayeeID         *uuid.UUID     // nil keeps the payee
	AddTags         []string
}

// Categorize returns the next version of t. Balance-sheet postings keep their ids and
// status, so a reconciled posting does not block it; category postings are never reconciled.
func (t Transaction) Categorize(
	c Categorization,
	accounts map[uuid.UUID]Account,
) (Transaction, error) {
	if t.VoidedAt != nil {
		return Transaction{}, ErrVoided
	}

	if c.ExpectedVersion != t.Version {
		return Transaction{}, ErrVersionConflict
	}

	var kept, replaced []Posting
	for _, p := range t.Postings {
		if accounts[p.AccountID].IsCategory() {
			replaced = append(replaced, p)
		} else {
			kept = append(kept, p)
		}
	}

	if len(replaced) == 0 {
		return Transaction{}, ErrNotCategorizable
	}

	if c.Parts != nil {
		parts, err := categoryPostings(t, replaced, c.Parts, accounts)
		if err != nil {
			return Transaction{}, err
		}

		t.Postings = append(slices.Clip(kept), parts...)
	}

	if c.PayeeID != nil {
		t.PayeeID = *c.PayeeID
	}

	tags, err := normalizeTags(append(slices.Clip(t.Tags), c.AddTags...))
	if err != nil {
		return Transaction{}, err
	}

	t.Tags = tags
	t.Version++

	return t, nil
}

// ReassignCategory returns the next version of t with its postings on from moved to into,
// keeping their amounts and memos (A75).
func (t Transaction) ReassignCategory(from uuid.UUID, into Account) (Transaction, error) {
	if t.VoidedAt != nil {
		return Transaction{}, ErrVoided
	}

	if !into.IsOpenOn(t.Date) {
		return Transaction{}, &FieldError{
			Field:   "into",
			Message: "account is not open on " + t.Date.Format(time.DateOnly),
			Err:     ErrAccountClosed,
		}
	}

	postings := make([]Posting, len(t.Postings))
	for i, p := range t.Postings {
		if p.AccountID == from {
			p.ID, p.AccountID = uuid.Nil, into.ID
		}

		postings[i] = p
	}

	t.Postings = postings
	t.Version++

	return t, nil
}

// KeepsAccountSide reports whether next keeps the date, the links and every posting of t outside
// its categories, and carries no investment detail, so it changes at most the category postings,
// the description, the payee and the tags (A281 TD5).
func (t Transaction) KeepsAccountSide(next Transaction, accounts map[uuid.UUID]Account) bool {
	if t.Trade != nil || t.Income != nil || t.CorporateAction != nil {
		return false
	}

	category := func(p Posting) bool { return accounts[p.AccountID].IsCategory() }
	t.Postings = slices.DeleteFunc(slices.Clone(t.Postings), category)
	next.Postings = slices.DeleteFunc(slices.Clone(next.Postings), category)

	return t.KeepsEntries(next)
}

// CorrectCategories returns the next version of t with the category postings, the description,
// the payee and the tags of next. The other postings keep their rows, so a reconciled one keeps
// its status (A281 TD5).
func (t Transaction) CorrectCategories(
	next Transaction,
	expectedVersion int,
	accounts map[uuid.UUID]Account,
) (Transaction, error) {
	parts := []CategoryPart{}
	for _, p := range next.Postings {
		if accounts[p.AccountID].IsCategory() {
			parts = append(parts, CategoryPart{p.AccountID, p.Amount, p.Memo})
		}
	}

	corrected, err := t.Categorize(
		Categorization{ExpectedVersion: expectedVersion, Parts: parts},
		accounts,
	)
	if err != nil {
		return Transaction{}, err
	}

	return corrected.withDetails(next)
}

func categoryPostings(
	t Transaction,
	replaced []Posting,
	parts []CategoryPart,
	accounts map[uuid.UUID]Account,
) ([]Posting, error) {
	if len(parts) == 0 || len(parts) > maxCategoryParts {
		return nil, invalid("parts", fmt.Sprintf("must have 1 to %d parts", maxCategoryParts))
	}

	instrument, total, err := replacedTotal(replaced)
	if err != nil {
		return nil, err
	}

	out := make([]Posting, len(parts))

	var sum int64
	for i, part := range parts {
		posting, err := categoryPosting(t, part, i, instrument, accounts)
		if err != nil {
			return nil, err
		}

		sum += part.Amount.Amount()
		out[i] = posting
	}

	if sum != total {
		return nil, invalid("parts", fmt.Sprintf("must sum to %d", total))
	}

	return out, nil
}

func replacedTotal(replaced []Posting) (money.Currency, int64, error) {
	instrument := replaced[0].Amount.Currency()

	var total int64
	for _, p := range replaced {
		if p.Amount.Currency() != instrument || p.Weight != p.Amount {
			return "", 0, invalid(
				"parts",
				"category postings in several currencies cannot be categorized",
			)
		}

		total += p.Amount.Amount()
	}

	return instrument, total, nil
}

func categoryPosting(
	t Transaction,
	part CategoryPart,
	i int,
	instrument money.Currency,
	accounts map[uuid.UUID]Account,
) (Posting, error) {
	field := func(name string) string { return fmt.Sprintf("parts[%d].%s", i, name) }

	a, ok := accounts[part.AccountID]
	switch {
	case !ok || a.BooksID != t.BooksID:
		return Posting{}, &FieldError{
			Field:   field("account_id"),
			Message: "unknown account",
			Err:     ErrUnknownAccount,
		}
	case !a.IsCategory():
		return Posting{}, invalid(field("account_id"), "must be an income or expense account")
	case !a.IsOpenOn(t.Date):
		return Posting{}, &FieldError{
			Field:   field("account_id"),
			Message: "account is not open on the transaction date",
			Err:     ErrAccountClosed,
		}
	case a.Instrument != instrument || part.Amount.Currency() != instrument:
		return Posting{}, invalid(field("amount"), "must be in the currency "+string(instrument))
	case part.Amount.IsZero():
		return Posting{}, invalid(field("amount"), "must not be zero")
	case utf8.RuneCountInString(part.Memo) > maxTextLength:
		return Posting{}, invalid(field("memo"), "must have at most 500 characters")
	}

	return Posting{
		AccountID: a.ID,
		Amount:    part.Amount,
		Weight:    part.Amount,
		Status:    defaultPostStatus,
		Memo:      part.Memo,
	}, nil
}

// CategoriesChanged reports whether the category postings of prev and next differ as
// multisets of account and amount.
func CategoriesChanged(prev, next Transaction, accounts map[uuid.UUID]Account) bool {
	return !slices.Equal(categoryKeys(prev, accounts), categoryKeys(next, accounts))
}

func categoryKeys(t Transaction, accounts map[uuid.UUID]Account) []string {
	var keys []string
	for _, p := range t.Postings {
		if accounts[p.AccountID].IsCategory() {
			keys = append(keys, p.AccountID.String()+" "+p.Amount.String())
		}
	}

	slices.Sort(keys)

	return keys
}
