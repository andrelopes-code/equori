package toolapi

import (
	"context"
	"strings"
	"time"

	"github.com/andrelopes-code/equori/internal/ledger/app"
	"github.com/andrelopes-code/equori/internal/ledger/domain"
	"github.com/andrelopes-code/equori/internal/platform/money"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

func planChange(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in changeTransactionIn,
) (changePlan, error) {
	var p changePlan

	id, err := requiredID(in.TransactionID, "transaction_id")
	if err != nil {
		return p, err
	}

	if p.current, err = svc.Transaction(ctx, booksID, id); err != nil {
		return p, err
	}

	given := map[string]bool{
		"reason": in.Reason != "", "date": !in.Date.IsZero(), "description": in.Description != "",
		"payee_id": in.PayeeID != "", "tags": in.Tags != nil, "amount": in.Amount != "",
		"from_account_id": in.FromAccountID != "", "to_account_id": in.ToAccountID != "",
		"allocations": len(in.Allocations) > 0,
	}
	switch in.Action {
	case "correct":
		return planCorrect(ctx, svc, booksID, in, given, p)
	case "make_transfer":
		return planMakeTransfer(ctx, svc, booksID, in, given, p)
	default:
		return planReimburse(ctx, svc, booksID, in, given, p)
	}
}

func planCorrect(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in changeTransactionIn,
	given map[string]bool,
	p changePlan,
) (changePlan, error) {
	used := []string{
		"reason",
		"date",
		"description",
		"payee_id",
		"tags",
		"amount",
		"from_account_id",
		"to_account_id",
	}
	if err := unusedFields("correct", given, used...); err != nil {
		return p, err
	}

	if in.Reason == "" {
		return p, tool.InvalidArgument("reason", "is required for correct")
	}

	if err := installmentFields(p.current, given); err != nil {
		return p, err
	}

	var err error

	if p.next, err = correctedTransaction(ctx, svc, booksID, p.current, in); err != nil {
		return p, err
	}

	if p.current.KeepsEntries(p.next) {
		return p, nil
	}

	return p, correctable(p.current)
}

// correctable refuses at preview a correction of the date, amount or accounts that the
// confirmation refuses (A227 IC1, A228 IO27), and names the step that makes it (A276 TD2).
func correctable(t domain.Transaction) error {
	switch {
	case t.Trade != nil || t.Income != nil:
		return &tool.Error{
			Code: "investment_transaction",
			Detail: "the date, amount or accounts of a trade or income change through " +
				"record_investment with this transaction_id; the order is replaced whole: repeat " +
				"every field that stays from the trade or income of get_transaction",
		}
	case t.CorporateAction != nil:
		return &tool.Error{
			Code: "investment_transaction",
			Detail: "a corporate action is voided with void_transaction and recorded again " +
				"with record_corporate_action",
		}
	}

	return unlockFirst(t)
}

// unlockFirst refuses at preview a change of the postings of a transaction with a reconciled
// posting, which the confirmation refuses (checkMutable), and names the step that allows it.
func unlockFirst(t domain.Transaction) error {
	for _, posting := range t.Postings {
		if posting.Status == domain.StatusReconciled {
			return &tool.Error{
				Code: "posting_reconciled",
				Detail: "the transaction has a posting reconciled on account " +
					posting.AccountID.String() + "; propose reconcile_account action unlock " +
					"on that account from " + t.Date.Format(time.DateOnly) + " first",
			}
		}
	}

	return nil
}

func planMakeTransfer(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in changeTransactionIn,
	given map[string]bool,
	p changePlan,
) (changePlan, error) {
	if err := unusedFields("make_transfer", given, "to_account_id"); err != nil {
		return p, err
	}

	to, err := requiredID(in.ToAccountID, "to_account_id")
	if err != nil {
		return p, err
	}

	p.transfer, err = svc.Account(ctx, booksID, to)

	return p, err
}

func planReimburse(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in changeTransactionIn,
	given map[string]bool,
	p changePlan,
) (changePlan, error) {
	if err := unusedFields("reimburse", given, "allocations"); err != nil {
		return p, err
	}

	if len(in.Allocations) == 0 {
		return p, tool.InvalidArgument("allocations", "is required for reimburse")
	}

	var unit money.Money
	for _, po := range p.current.Postings {
		unit = po.Amount
		break
	}

	for _, a := range in.Allocations {
		expenseID, err := requiredID(a.ExpenseID, "allocations")
		if err != nil {
			return p, err
		}

		expense, err := svc.Transaction(ctx, booksID, expenseID)
		if err != nil {
			return p, err
		}

		amount, err := tool.ParsePositive("allocations", a.Amount, unit)
		if err != nil {
			return p, err
		}

		p.allocs = append(p.allocs, app.AllocationRequest{OriginalID: expenseID, Amount: amount})
		p.expenses = append(p.expenses, expense)
	}

	return p, nil
}

// installmentFields rejects the correct arguments an installment purchase does not take.
func installmentFields(cur domain.Transaction, given map[string]bool) error {
	if !cur.HasInstallments() {
		return nil
	}

	var blocked []string
	for _, f := range []string{"date", "amount", "from_account_id", "to_account_id"} {
		if given[f] {
			blocked = append(blocked, f)
		}
	}

	if len(blocked) == 0 {
		return nil
	}

	return tool.InvalidArgument(blocked[0], strings.Join(blocked, ", ")+
		" of an installment purchase change through refunds, cancellation or anticipation: handle_card_purchase does")
}

// sides returns the indexes of the source and the destination of a two-posting transaction.
func sides(t domain.Transaction) (from, to int, ok bool) {
	if len(t.Postings) != 2 {
		return 0, 0, false
	}

	if t.Postings[0].Amount.IsNegative() {
		return 0, 1, true
	}

	return 1, 0, true
}
