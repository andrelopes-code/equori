// Package toolapi declares the ledger's tools for language models (ADR 012).
package toolapi

import (
	"context"
	"strconv"
	"strings"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ledger/app"
	"github.com/andrelopes-code/equori/internal/ledger/domain"
	"github.com/andrelopes-code/equori/internal/platform/money"
	"github.com/andrelopes-code/equori/internal/platform/page"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

func Tools(svc *app.Service, files ConversationFile) []tool.Tool {
	return []tool.Tool{
		tool.WithUndo(
			rehearsed(svc, func(s *app.Service) tool.Tool { return attachFile(s, files) }),
			undoAttach,
		),
		rehearsed(svc, detachAttachment),
		listAccounts(
			svc,
		),
		getBalances(svc),
		searchTransactions(svc),
		getTransaction(svc),
		listPayeesAndTags(svc),
		getAccountDetails(svc),
		getStatement(svc),
		tool.WithUndo(rehearsed(svc, recordTransaction), undoByVoid),
		tool.WithUndo(rehearsed(svc, changeTransaction), undoCorrect),
		tool.WithUndo(rehearsed(svc, categorizeTransactions), undoCategorize),
		rehearsed(svc, restoreTransaction),
		rehearsed(svc, voidTransaction),
		tool.WithUndo(rehearsed(svc, manageCard), undoCard),
		rehearsed(svc, handleCardPurchase),
		rehearsed(svc, settleStatement),
		tool.WithUndo(rehearsed(svc, manageAccountsAndPayees), undoOrganize),
		rehearsed(svc, reconcileAccount),
		tool.WithUndo(rehearsed(svc, recordInvestment), undoByVoid),
		tool.WithUndo(recordFixedIncome(svc), undoByVoid),
		tool.WithUndo(rehearsed(svc, transferCustody), undoByVoid),
		tool.WithUndo(rehearsed(svc, recordCorporateAction), undoByVoid),
		rehearsed(svc, recordBrokerageNote),
		importInvestmentFile(svc, files),
		rehearsed(svc, setBaseCurrency),
		getHoldingLots(svc),
		rehearsed(svc, setCardFace),
		estimateRedemption(svc),
	}
}

// rehearsed builds a write tool whose preview runs its call on a copy of the ledger that is rolled
// back (ADR 041). record_fixed_income is left out: its call defines a contract in Market data,
// outside the ledger's transaction, and its preview runs CheckFixedIncome. import_investment_file
// previews by its own dry run.
func rehearsed(svc *app.Service, build func(*app.Service) tool.Tool) tool.Tool {
	return tool.Rehearsed(build(svc), func(ctx context.Context, fn func(tool.Tool) error) error {
		return svc.DryRun(ctx, func(dry *app.Service) error { return fn(build(dry)) })
	})
}

type accountClass string

func (accountClass) Values() []string {
	return []string{"asset", "liability", "equity", "income", "expense"}
}

// allAccounts reads every account of the book in the order of ListAccounts, by class and then name.
func allAccounts(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
) (map[uuid.UUID]domain.Account, []domain.Account, error) {
	var all []domain.Account

	p := page.Request[app.AccountKey]{Limit: page.MaxLimit}
	for {
		rows, next, err := svc.ListAccounts(ctx, booksID, p)
		if err != nil {
			return nil, nil, err
		}

		all = append(all, rows...)

		if next == nil {
			break
		}

		p.After = next
	}

	byID := make(map[uuid.UUID]domain.Account, len(all))
	for _, a := range all {
		byID[a.ID] = a
	}

	return byID, all, nil
}

// allPages reads every page of a listing at the largest page size.
func allPages[T, K any](list func(page.Request[K]) ([]T, *K, error)) ([]T, error) {
	var all []T

	p := page.Request[K]{Limit: page.MaxLimit}
	for {
		rows, next, err := list(p)
		if err != nil {
			return nil, err
		}

		all = append(all, rows...)
		if next == nil {
			return all, nil
		}

		p.After = next
	}
}

// minorMoney builds an amount in minor units of the instrument of unit.
func minorMoney(unit money.Money, amount int64) (tool.Money, error) {
	m, err := money.NewOf(amount, unit.Currency(), unit.Scale())
	return tool.MoneyOf(m), err
}

// itemOf describes t by its first non-category posting and its first named category.
func itemOf(t domain.Transaction, accounts map[uuid.UUID]domain.Account) tool.Item {
	it := tool.Item{Description: t.Description, Date: tool.DateValue(t.Date).Date}

	for _, p := range t.Postings {
		a := accounts[p.AccountID]

		switch {
		case !a.IsCategory() && it.Account == "":
			it.Account, it.Amount = a.Name, tool.MoneyValue(p.Amount)
		case a.IsCategory() && it.Category == "" && !isUncategorizedRole(a):
			it.Category = a.Name
		}
	}

	return it
}

func isUncategorizedRole(a domain.Account) bool {
	return a.SystemRole == domain.RoleUncategorizedExpense ||
		a.SystemRole == domain.RoleUncategorizedIncome
}

// percentBP reads a percent with at most two decimals, such as 25 or 12.5, as basis points.
func percentBP(s string) (int, bool) {
	whole, frac, _ := strings.Cut(s, ".")
	if len(frac) > 2 {
		return 0, false
	}

	n, err := strconv.Atoi(whole + (frac + "00")[:2])

	return n, err == nil && whole != ""
}
