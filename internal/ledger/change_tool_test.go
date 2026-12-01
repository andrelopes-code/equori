package ledger_test

import (
	"encoding/json"
	"maps"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/platform/auth"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

func TestChangeTransactionCorrect(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	id := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.checking, -12000),
		apitest.Posting(f.food, 12000),
	)
	args := map[string]any{
		"transaction_id": id,
		"action":         "correct",
		"amount":         "130.00",
		"reason":         "typo",
	}

	p := previewTool(t, f.h, "change_transaction", args)
	if p.Action != "change_transaction.correct" {
		t.Fatalf("action = %q", p.Action)
	}

	want := tool.Change{
		Field:  "amount",
		Before: tool.Value{Amount: "120.00", Currency: "BRL"},
		After:  tool.Value{Amount: "130.00", Currency: "BRL"},
	}
	// Spec 2026-11-15 section 7: the target is the transaction's description, no sentence.
	if !slices.Contains(p.Changes, want) || p.Basis != "v1" || len(p.Items) != 1 ||
		p.Target != p.Items[0].Description || strings.Contains(p.Target, " of ") {
		t.Fatalf("preview = %+v", p)
	}

	var out writeOut
	toolOutput(t, f.h, "change_transaction", args, &out)

	if out.Version != 2 || !slices.Equal(postingAmounts(t, f.h, id), []int64{-13000, 13000}) {
		t.Errorf("out = %+v", out)
	}

	var got getTransactionOut
	toolOutput(t, f.h, "get_transaction", map[string]any{"transaction_id": id}, &got)

	if len(got.History) != 1 || got.History[0].Reason != "typo" {
		t.Errorf("history = %+v", got.History)
	}

	delete(args, "reason")
	f.h.ExpectToolError(f.h.Tool("change_transaction", args), "invalid_arguments", "reason")
}

func TestChangeTransactionCorrectThreePostings(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	id := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.checking, -10000),
		apitest.Posting(f.food, 6000),
		apitest.Posting(f.transport, 4000),
	)
	f.h.ExpectToolError(
		f.h.Tool(
			"change_transaction",
			map[string]any{
				"transaction_id": id,
				"action":         "correct",
				"amount":         "90.00",
				"reason":         "x",
			},
		),
		"invalid_arguments",
		"amount",
	)
}

func TestChangeTransactionTransfer(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	id := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.checking, -5000),
		apitest.Posting(f.food, 5000),
	)
	args := map[string]any{
		"transaction_id": id,
		"action":         "make_transfer",
		"to_account_id":  f.emergency,
	}
	p := previewTool(t, f.h, "change_transaction", args)

	want := tool.Change{
		Field:  "account",
		Before: tool.TextValue("Food"),
		After:  tool.TextValue("Emergency fund"),
	}
	if len(p.Changes) != 1 || p.Changes[0] != want {
		t.Fatalf("preview = %+v", p)
	}

	var out writeOut
	toolOutput(t, f.h, "change_transaction", args, &out)

	if !slices.Equal(postingAmounts(t, f.h, out.TransactionID), []int64{-5000, 5000}) {
		t.Errorf("out = %+v", out)
	}

	f.h.ExpectToolError(
		f.h.Tool(
			"change_transaction",
			map[string]any{"transaction_id": id, "action": "make_transfer"},
		),
		"invalid_arguments",
		"to_account_id",
	)
}

func TestChangeTransactionReimburse(t *testing.T) {
	t.Parallel()
	b := newReimbursementBooks(t)
	expense := b.expense("2026-10-17", 1500)
	inflow := b.inflow("2026-10-20", 1500)
	args := map[string]any{
		"transaction_id": inflow,
		"action":         "reimburse",
		"allocations":    []map[string]any{{"expense_id": expense, "amount": "15.00"}},
	}

	p := previewTool(t, b.h, "change_transaction", args)
	if len(p.Changes) != 2 || p.Changes[0].Field != "reimbursed" ||
		p.Changes[1].After.Amount != "15.00" {
		t.Fatalf("preview = %+v", p)
	}

	var out writeOut
	toolOutput(t, b.h, "change_transaction", args, &out)

	if out.Version != 2 {
		t.Errorf("out = %+v", out)
	}

	b.h.ExpectToolError(
		b.h.Tool(
			"change_transaction",
			map[string]any{"transaction_id": inflow, "action": "reimburse"},
		),
		"invalid_arguments",
		"allocations",
	)
}

// S797 (A276 TD1): a correction of the description, payee or tags changes no posting, so it
// applies to a trade and to a reconciled transaction at the first proposal.
func TestChangeTransactionCorrectsDetailsOfAnyTransaction(t *testing.T) {
	t.Parallel()
	inv := newInvestFixture(t)
	buy := inv.trade(t, "buy", "2026-10-05", 150, "10.05", 0)
	f := newReconciledFixture(t)

	cases := []struct {
		name, id string
		h        *apitest.Harness
	}{
		{"trade", buy.ID, inv.h},
		{"reconciled", f.reconciled, f.h},
	}
	for _, c := range cases {
		before := c.h.Transaction(c.id)
		args := map[string]any{
			"transaction_id": c.id,
			"action":         "correct",
			"description":    "Renamed",
			"reason":         "name",
		}

		p := previewTool(t, c.h, "change_transaction", args)

		want := tool.Change{
			Field:  "description",
			Before: tool.TextValue(before.Description),
			After:  tool.TextValue("Renamed"),
		}
		if len(p.Changes) != 1 || p.Changes[0] != want {
			t.Fatalf("%s: preview = %+v", c.name, p.Changes)
		}

		var out writeOut
		toolOutput(t, c.h, "change_transaction", args, &out)

		after := c.h.Transaction(c.id)
		if after.Version != 2 || after.Description != "Renamed" ||
			!slices.Equal(after.Postings, before.Postings) {
			t.Errorf("%s: before %+v, after %+v", c.name, before, after)
		}
	}
}

// S798 (A276 TD2): the preview refuses a correction the confirmation refuses, and names the step
// that makes it, so the assistant never shows a proposal that cannot apply.
func TestChangeTransactionRefusedAtPreview(t *testing.T) {
	t.Parallel()
	inv := newInvestFixture(t)
	buy := inv.trade(t, "buy", "2026-10-05", 150, "10.05", 0)
	f := newReconciledFixture(t)

	cases := []struct {
		name, id, field, value, code, step string
		h                                  *apitest.Harness
	}{
		{"trade date", buy.ID, "date", "2026-10-06", "investment_transaction",
			"record_investment", inv.h},
		{"reconciled amount", f.reconciled, "amount", "130.00", "posting_reconciled",
			"reconcile_account", f.h},
	}
	for _, c := range cases {
		args := map[string]any{
			"transaction_id": c.id,
			"action":         "correct",
			c.field:          c.value,
			"reason":         "fix",
		}

		e := previewToolError(t, c.h, "change_transaction", args)

		if e.Code != c.code || !strings.Contains(e.Detail, c.step) {
			t.Errorf("%s: error = %+v", c.name, e)
		}
	}

	void := map[string]any{"transaction_id": f.reconciled, "reason": "duplicate"}

	e := previewToolError(t, f.h, "void_transaction", void)

	if e.Code != "posting_reconciled" || !strings.Contains(e.Detail, "reconcile_account") {
		t.Errorf("void: error = %+v", e)
	}
}

// S799 (A276 TD3): get_transaction returns the stored order of a trade and the reconciled
// postings, so a correction repeats the stored values and plans the unlock.
func TestGetTransactionShowsOrderAndReconciled(t *testing.T) {
	t.Parallel()
	inv := newInvestFixture(t)
	buy := inv.trade(t, "buy", "2026-10-05", 150, "10.05", 490)
	f := newReconciledFixture(t)

	var trade struct {
		Transaction struct {
			Trade map[string]any `json:"trade"`
		} `json:"transaction"`
	}
	toolOutput(t, inv.h, "get_transaction", map[string]any{"transaction_id": buy.ID}, &trade)

	want := map[string]any{
		"kind":            "buy",
		"account_id":      inv.mxrf11,
		"cash_account_id": inv.cash,
		"quantity":        "150",
		"unit_price":      "10.05",
		"fees":            map[string]any{"amount": "4.90", "currency": "BRL"},
		"taxes":           map[string]any{"amount": "0.00", "currency": "BRL"},
		"costs_pending":   false,
		"settlement_date": "2026-10-07",
	}
	if !reflect.DeepEqual(trade.Transaction.Trade, want) {
		t.Errorf("trade = %v", trade.Transaction.Trade)
	}

	var rec struct {
		Transaction struct {
			Postings []struct {
				AccountName string `json:"account_name"`
				Reconciled  bool   `json:"reconciled"`
			} `json:"postings"`
		} `json:"transaction"`
	}
	toolOutput(t, f.h, "get_transaction", map[string]any{"transaction_id": f.reconciled}, &rec)

	got := map[string]bool{}
	for _, p := range rec.Transaction.Postings {
		got[p.AccountName] = p.Reconciled
	}

	if want := map[string]bool{"Nubank checking": true, "Food": false}; !maps.Equal(got, want) {
		t.Errorf("reconciled = %v", got)
	}
}

func TestChangeTransactionOtherUser(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	other := f.h.Login("other@example.com")
	var a, b, tx struct {
		ID string `json:"id"`
	}
	f.h.Call(other, http.MethodPost, "/api/v1/accounts", map[string]any{"name": "A", "class": "asset", "currency": "BRL", "kind": "checking"}).
		Decode(t, &a)
	f.h.Call(other, http.MethodPost, "/api/v1/accounts", map[string]any{"name": "B", "class": "expense", "currency": "BRL"}).
		Decode(t, &b)
	f.h.Call(other, http.MethodPost, "/api/v1/transactions", map[string]any{
		"date":        "2026-10-20",
		"description": "x",
		"postings": []map[string]any{
			apitest.Posting(a.ID, -100),
			apitest.Posting(b.ID, 100),
		},
	}).
		Decode(t, &tx)
	f.h.ExpectToolError(
		f.h.Tool(
			"change_transaction",
			map[string]any{"transaction_id": tx.ID, "action": "correct", "reason": "x"},
		),
		"not_found",
		"",
	)
}

// previewToolError previews a write tool as the owner and returns its tool error.
func previewToolError(t *testing.T, h *apitest.Harness, name string, args any) tool.Error {
	t.Helper()

	b, err := json.Marshal(args)
	if err != nil {
		t.Fatal(err)
	}

	_, res, err := h.App.Tools.Preview(h.WithIdentity("owner@example.com", auth.RoleOwner), name, b)
	if err != nil || !res.IsError {
		t.Fatalf("preview %s: %v %s", name, err, res.Content)
	}

	var e tool.Error
	if err := json.Unmarshal(res.Content, &e); err != nil {
		t.Fatal(err)
	}

	return e
}

type reconciledFixture struct {
	fixture
	reconciled string
}

// newReconciledFixture records an expense of 120.00 on 2026-10-15 and reconciles its checking
// account on 2026-10-31.
func newReconciledFixture(t *testing.T) reconciledFixture {
	t.Helper()

	f := reconciledFixture{fixture: newFixture(t, apitest.Today("2026-11-05"))}
	f.reconciled = f.h.Record(
		"2026-10-15",
		apitest.Posting(f.checking, -12000),
		apitest.Posting(f.food, 12000),
	)

	if r := assertBalance(f.h, f.checking, "2026-10-31", -12000); r.Status != http.StatusCreated {
		t.Fatalf("assertion status %d: %s", r.Status, r.Body)
	}

	return f
}
