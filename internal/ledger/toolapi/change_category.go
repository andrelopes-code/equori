package toolapi

import (
	"context"

	"github.com/andrelopes-code/equori/internal/ledger/app"
	"github.com/andrelopes-code/equori/internal/ledger/domain"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// checkCategoryFields refuses category_id beside the arguments that choose the postings.
func checkCategoryFields(in changeTransactionIn) error {
	given := len(in.Splits) > 0 || in.FromAccountID != "" || in.ToAccountID != ""
	if in.CategoryID != "" && given {
		return tool.InvalidArgument(
			"category_id",
			"cannot be combined with splits, from_account_id or to_account_id",
		)
	}

	return nil
}

// applyCorrectedCategory replaces the category side of next, a transaction with one source and
// one destination, by category_id.
func applyCorrectedCategory(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	next *domain.Transaction,
	in changeTransactionIn,
	from, to int,
) error {
	if in.CategoryID == "" {
		return nil
	}

	category, err := requiredID(in.CategoryID, "category_id")
	if err != nil {
		return err
	}

	account, err := svc.Account(ctx, booksID, category)
	if err != nil {
		return err
	}

	if !account.IsCategory() {
		return tool.InvalidArgument("category_id", "is not a category")
	}

	if len(next.Postings) != 2 {
		return tool.InvalidArgument(
			"category_id",
			"applies only to a transaction with one source and one destination",
		)
	}

	side, err := categorySide(ctx, svc, booksID, *next, from, to)
	if err != nil {
		return err
	}

	next.Postings[side].AccountID = account.ID

	return nil
}

// categorySide returns the index of the posting that holds a category; exactly one does.
func categorySide(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	t domain.Transaction,
	from, to int,
) (int, error) {
	side := -1

	for _, i := range []int{from, to} {
		a, err := svc.Account(ctx, booksID, t.Postings[i].AccountID)
		if err != nil {
			return 0, err
		}

		if !a.IsCategory() {
			continue
		}

		if side >= 0 {
			side = -1

			break
		}

		side = i
	}

	if side < 0 {
		return 0, tool.InvalidArgument(
			"category_id",
			"applies only to a transaction with one category side",
		)
	}

	return side, nil
}
