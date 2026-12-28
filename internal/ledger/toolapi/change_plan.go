package toolapi

import (
	"context"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"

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
		"payee_id": in.PayeeID != "", "payee_name": in.PayeeName != "",
		"category_id": in.CategoryID != "", "tags": in.Tags != nil, "amount": in.Amount != "",
		"from_account_id": in.FromAccountID != "", "to_account_id": in.ToAccountID != "",
		"splits": len(in.Splits) > 0, "allocations": len(in.Allocations) > 0,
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
		"payee_name",
		"category_id",
		"tags",
		"amount",
		"from_account_id",
		"to_account_id",
		"splits",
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

	p.split = len(in.Splits) > 0

	var err error
	if p.next, err = correctedTransaction(ctx, svc, booksID, p.current, in); err != nil {
		return p, err
	}

	if err = planCorrectPayee(ctx, svc, booksID, in, &p); err != nil {
		return p, err
	}

	if p.current.KeepsEntries(p.next) {
		return p, nil
	}

	accounts, _, err := allAccounts(ctx, svc, booksID)
	if err != nil || p.current.KeepsAccountSide(p.next, accounts) {
		return p, err
	}

	return p, correctable(p.current)
}

// planCorrectPayee resolves payee_name: an existing payee goes into p.next, a new one waits in
// p.payeeName for the confirmation.
func planCorrectPayee(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in changeTransactionIn,
	p *changePlan,
) error {
	if in.PayeeName == "" {
		return nil
	}

	id, create, err := planPayee(ctx, svc, booksID, in.PayeeID, in.PayeeName)
	if err != nil {
		return err
	}

	if p.payeeName = create; create == "" {
		p.next.PayeeID = id
	}

	return nil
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
	for _, f := range []string{"date", "amount", "from_account_id", "to_account_id", "splits", "category_id"} {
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

// applyCorrectedSplits replaces the destinations of next, a copy of the current transaction, by
// the splits of in; the origin keeps its posting (A279 AE3).
func applyCorrectedSplits(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	next *domain.Transaction,
	in changeTransactionIn,
) error {
	if in.ToAccountID != "" {
		return tool.InvalidArgument("splits", "cannot be combined with to_account_id")
	}

	origin, ok := singleOrigin(next.Postings)
	if !ok {
		return tool.InvalidArgument("splits", "applies only to a transaction with one source; "+
			"void this one and record it again with sources")
	}

	total := origin.Amount.Neg()

	var err error
	if in.Amount != "" {
		if total, err = tool.ParsePositive("amount", in.Amount, total); err != nil {
			return err
		}
	}

	inputs := make([]partInput, len(in.Splits))
	for i, s := range in.Splits {
		inputs[i] = partInput{"to_account_id", s.ToAccountID, s.Amount}
	}

	parts, err := planParts(ctx, svc, booksID, "splits", inputs, total)
	if err != nil {
		return err
	}

	settings, err := svc.Settings(ctx, booksID)
	if err != nil {
		return err
	}

	if total.Currency() != settings.BaseCurrency || !allIn(settings.BaseCurrency, parts) {
		return tool.InvalidArgument("splits", "takes accounts in the base currency only")
	}

	origin.Amount, origin.Weight = total.Neg(), money.Money{}
	next.Postings = append([]domain.Posting{origin}, splitPostings(next.Postings, parts)...)

	return nil
}

func singleOrigin(postings []domain.Posting) (domain.Posting, bool) {
	var origins []domain.Posting
	for _, po := range postings {
		if po.Amount.IsNegative() {
			origins = append(origins, po)
		}
	}

	if len(origins) != 1 {
		return domain.Posting{}, false
	}

	return origins[0], true
}

// splitPostings builds the destination postings; an account that already received a part keeps
// its memo.
func splitPostings(current []domain.Posting, parts []entryPart) []domain.Posting {
	postings := make([]domain.Posting, len(parts))
	for i, p := range parts {
		postings[i] = domain.Posting{AccountID: p.account.ID, Amount: p.amount}

		if j := slices.IndexFunc(current, func(po domain.Posting) bool {
			return po.AccountID == p.account.ID
		}); j >= 0 {
			postings[i].Memo = current[j].Memo
		}
	}

	return postings
}

// splitChanges states what splits change of the origin; the lines of the preview state the
// destinations.
func splitChanges(
	cur, next domain.Transaction,
	accounts map[uuid.UUID]domain.Account,
) []tool.Change {
	before, _ := singleOrigin(cur.Postings)
	after, _ := singleOrigin(next.Postings)

	var out []tool.Change
	if before.Amount != after.Amount {
		out = append(out, tool.Change{
			Field:  "amount",
			Before: tool.MoneyValue(before.Amount.Neg()),
			After:  tool.MoneyValue(after.Amount.Neg()),
		})
	}

	return append(out, accountChanges(accounts[before.AccountID], accounts[after.AccountID])...)
}
