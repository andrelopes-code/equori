package ledger_test

import (
	"net/http"
	"slices"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
)

// S819 (A281 TD5): one correction changes the category, the payee, the tags and the description of
// a reconciled transaction; the account posting keeps its row and the account stays reconciled.
func TestCorrectCategoriesOfReconciledTransaction(t *testing.T) {
	t.Parallel()
	f := newReconciledFixture(t)

	var payee idOnly
	f.h.MustDo(
		http.MethodPost,
		"/api/v1/payees",
		map[string]string{"name": "Mercado"},
		http.StatusCreated,
		&payee,
	)

	before := f.h.Transaction(f.reconciled)
	body := reconciledCorrection(
		"2026-10-15",
		apitest.Posting(f.checking, -12000),
		apitest.Posting(f.restaurant, 7000),
		apitest.Posting(f.transport, 5000),
	)
	body["description"] = "Lunch and ride"
	body["payee_id"] = payee.ID
	body["tags"] = []string{"trip"}

	var out struct {
		apitest.TransactionView
		PayeeID string   `json:"payee_id"`
		Tags    []string `json:"tags"`
	}
	f.h.MustDo(
		http.MethodPut,
		"/api/v1/transactions/"+f.reconciled,
		body,
		http.StatusOK,
		&out,
	)

	if out.Version != 2 || out.Description != "Lunch and ride" || out.PayeeID != payee.ID ||
		len(out.Tags) != 1 || out.Tags[0] != "trip" {
		t.Errorf("transaction = %+v", out)
	}

	if len(out.Postings) != 3 || out.Postings[0] != before.Postings[0] ||
		out.Postings[0].Status != "reconciled" {
		t.Fatalf("postings = %+v, before %+v", out.Postings, before.Postings)
	}

	amounts := map[string]int64{}
	for _, p := range out.Postings[1:] {
		amounts[p.AccountID] = p.Amount.Amount
	}

	if amounts[f.restaurant] != 7000 || amounts[f.transport] != 5000 {
		t.Errorf("category postings = %+v", out.Postings[1:])
	}

	if s := reconciliationOf(f.h, f.checking); s.LastReconciledOn != "2026-10-31" {
		t.Errorf("reconciliation = %+v", s)
	}
}

// S819 (A281 TD5): the assistant's correction of the category of a reconciled transaction passes the
// preview and applies.
func TestChangeTransactionCategoryOfReconciled(t *testing.T) {
	t.Parallel()
	f := newReconciledFixture(t)
	args := map[string]any{
		"transaction_id": f.reconciled,
		"action":         "correct",
		"to_account_id":  f.restaurant,
		"reason":         "category",
	}

	previewTool(t, f.h, "change_transaction", args)

	var out writeOut
	toolOutput(t, f.h, "change_transaction", args, &out)

	got := f.h.Transaction(f.reconciled)
	if len(got.Postings) != 2 || got.Postings[0].Status != "reconciled" ||
		got.Postings[1].AccountID != f.restaurant {
		t.Errorf("postings = %+v", got.Postings)
	}
}

// S821 (A281 TD5): the correction form sends the source of a transfer first whatever the stored
// order, so a new description of a reconciled transfer applies in either order.
func TestCorrectDetailsOfReconciledTransfer(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-11-05"))
	id := f.h.Record(
		"2026-10-15",
		apitest.Posting(f.checking, 10000),
		apitest.Posting(f.wallet, -10000),
	)

	if r := assertBalance(f.h, f.checking, "2026-10-31", 10000); r.Status != http.StatusCreated {
		t.Fatalf("assertion status %d: %s", r.Status, r.Body)
	}

	before := f.h.Transaction(id)
	body := reconciledCorrection(
		"2026-10-15",
		apitest.Posting(f.wallet, -10000),
		apitest.Posting(f.checking, 10000),
	)
	body["description"] = "Cash deposit"

	f.h.MustDo(http.MethodPut, "/api/v1/transactions/"+id, body, http.StatusOK, nil)

	after := f.h.Transaction(id)
	if after.Version != 2 || after.Description != "Cash deposit" ||
		!slices.Equal(after.Postings, before.Postings) {
		t.Errorf("before %+v, after %+v", before, after)
	}
}

// S820 (A281 TD5): a correction that also changes the date, the amount or the account of a
// reconciled transaction is refused whole.
func TestCorrectReconciledTransactionRefused(t *testing.T) {
	t.Parallel()
	f := newReconciledFixture(t)

	cases := []struct {
		name string
		body map[string]any
	}{
		{"date", reconciledCorrection(
			"2026-10-16",
			apitest.Posting(f.checking, -12000),
			apitest.Posting(f.restaurant, 12000),
		)},
		{"amount", reconciledCorrection(
			"2026-10-15",
			apitest.Posting(f.checking, -13000),
			apitest.Posting(f.restaurant, 13000),
		)},
		{"account", reconciledCorrection(
			"2026-10-15",
			apitest.Posting(f.wallet, -12000),
			apitest.Posting(f.restaurant, 12000),
		)},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			f.h.ExpectProblem(
				f.h.Do(http.MethodPut, "/api/v1/transactions/"+f.reconciled, c.body),
				http.StatusConflict,
				"posting_reconciled",
				"",
			)
		})
	}

	if got := f.h.Transaction(f.reconciled); got.Version != 1 {
		t.Errorf("version = %d, want 1", got.Version)
	}
}

func reconciledCorrection(date string, postings ...map[string]any) map[string]any {
	body := tx(date, postings...)
	body["expected_version"] = 1
	body["reason"] = "fix"

	return body
}
