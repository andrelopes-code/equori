package toolapi

import (
	"context"
	"errors"
	"slices"
	"strconv"
	"strings"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ledger/app"
	"github.com/andrelopes-code/equori/internal/ledger/domain"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

type categorizeTransactionsIn struct {
	TransactionIDs []string `json:"transaction_ids"   jsonschema:"IDs of the transactions, from search_transactions; at most 50"`
	CategoryID     string   `json:"category_id"       jsonschema:"income or expense category from list_accounts"`
	PayeeID        string   `json:"payee_id,omitzero" jsonschema:"payee to set on each transaction, from list_payees_and_tags"`
}

type categorizeResult struct {
	TransactionID string `json:"transaction_id"`
	Version       int    `json:"version,omitzero" jsonschema:"version the transaction held before it was categorized"`
	Status        string `json:"status"           jsonschema:"categorized, not_found, version_conflict, transaction_voided or not_categorizable"`
}

type categorizeTransactionsOut struct {
	Results []categorizeResult `json:"results"`
}

type categorizePlan struct {
	category domain.Account
	items    []app.BulkItem
	txs      []domain.Transaction
	payeeID  uuid.UUID
}

func categorizeTransactions(svc *app.Service) tool.Tool {
	return tool.NewWrite(tool.Spec{
		Name: "categorize_transactions",
		Description: "Proposes giving one category to one or more transactions, and optionally a payee. " +
			"Use it when the user asks to categorize, classify or recategorize transactions, including every uncategorized transaction found by search_transactions. " +
			"Do not use it to split a transaction among categories: change_transaction does.",
		Effect: tool.Write,
	}, func(ctx context.Context, booksID int64, in categorizeTransactionsIn) (tool.Preview, error) {
		return previewCategorize(ctx, svc, booksID, in)
	}, func(ctx context.Context, booksID int64, in categorizeTransactionsIn) (categorizeTransactionsOut, error) {
		return runCategorize(ctx, svc, booksID, in)
	})
}

func previewCategorize(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in categorizeTransactionsIn,
) (tool.Preview, error) {
	p, err := planCategorize(ctx, svc, booksID, in)
	if err != nil {
		return tool.Preview{}, err
	}

	keys := make([]string, len(p.items))
	for i, it := range p.items {
		keys[i] = it.ID.String() + ":" + strconv.Itoa(it.ExpectedVersion)
	}

	slices.Sort(keys)

	accounts, _, err := allAccounts(ctx, svc, booksID)
	if err != nil {
		return tool.Preview{}, err
	}

	pv := tool.Preview{
		Action:  "categorize_transactions",
		Basis:   strings.Join(keys, ","),
		Changes: []tool.Change{{Field: "category", After: tool.TextValue(p.category.Name)}},
	}
	for _, t := range p.txs {
		pv.Items = append(pv.Items, itemOf(t, accounts))
	}

	if p.payeeID != uuid.Nil {
		names, err := svc.PayeeNames(ctx, booksID, []uuid.UUID{p.payeeID})
		if err != nil {
			return tool.Preview{}, err
		}

		pv.Changes = append(
			pv.Changes,
			tool.Change{Field: "payee", After: tool.TextValue(names[p.payeeID])},
		)
	}

	return pv, nil
}

func runCategorize(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in categorizeTransactionsIn,
) (categorizeTransactionsOut, error) {
	p, err := planCategorize(ctx, svc, booksID, in)
	if err != nil {
		return categorizeTransactionsOut{}, err
	}

	errs, err := svc.CategorizeMany(ctx, booksID, p.category.ID, p.items)
	if err != nil {
		return categorizeTransactionsOut{}, err
	}

	out := categorizeTransactionsOut{Results: make([]categorizeResult, len(p.items))}
	for i, it := range p.items {
		out.Results[i] = categorizeResult{
			TransactionID: it.ID.String(),
			Status:        bulkStatus(errs[i]),
		}
		if errs[i] == nil {
			out.Results[i].Version = it.ExpectedVersion
		}

		if errs[i] != nil || p.payeeID == uuid.Nil {
			continue
		}

		status, err := setCategorizedPayee(ctx, svc, booksID, it.ID, p.payeeID)
		if err != nil {
			return out, err
		}

		out.Results[i].Status = status
	}

	return out, nil
}

func setCategorizedPayee(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	id uuid.UUID,
	payeeID uuid.UUID,
) (string, error) {
	t, err := svc.Transaction(ctx, booksID, id)
	if err != nil {
		return "", err
	}

	cerrs, err := svc.Categorize(ctx, booksID, []app.Categorization{
		{
			TransactionID:   id,
			ExpectedVersion: t.Version,
			PayeeID:         &payeeID,
			Cause:           app.Cause{Method: app.MethodManual},
		},
	})
	if err != nil {
		return "", err
	}

	return bulkStatus(cerrs[0]), nil
}

// bulkStatus names an item error by the same words as the HTTP API (A78).
func bulkStatus(err error) string {
	switch {
	case err == nil:
		return "categorized"
	case errors.Is(err, app.ErrNotFound):
		return "not_found"
	case errors.Is(err, domain.ErrVersionConflict):
		return "version_conflict"
	case errors.Is(err, domain.ErrVoided):
		return "transaction_voided"
	}

	return "not_categorizable"
}

func planCategorize(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in categorizeTransactionsIn,
) (categorizePlan, error) {
	var p categorizePlan
	if n := len(in.TransactionIDs); n < 1 || n > 50 {
		return p, tool.InvalidArgument("transaction_ids", "must have between 1 and 50 items")
	}

	categoryID, err := requiredID(in.CategoryID, "category_id")
	if err != nil {
		return p, err
	}

	if p.payeeID, err = optionalID(in.PayeeID, "payee_id"); err != nil {
		return p, err
	}

	if p.category, err = svc.Account(ctx, booksID, categoryID); err != nil {
		return p, err
	}

	if !p.category.IsCategory() {
		return p, tool.InvalidArgument("category_id", "must be an income or expense category")
	}

	for _, s := range in.TransactionIDs {
		id, err := requiredID(s, "transaction_ids")
		if err != nil {
			return p, err
		}

		t, err := svc.Transaction(ctx, booksID, id)
		if err != nil {
			return p, err
		}

		p.items = append(p.items, app.BulkItem{ID: id, ExpectedVersion: t.Version})
		p.txs = append(p.txs, t)
	}

	return p, nil
}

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
