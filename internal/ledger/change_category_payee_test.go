package ledger_test

import (
	"encoding/json"
	"maps"
	"slices"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// AQ1: correct takes category_id for the category side, whichever side holds it.
func TestChangeTransactionCorrectCategory(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))

	cases := []struct {
		name         string
		postings     []map[string]any
		category     string
		before       string
		after        string
		categoryIdx  int
		wantPostings []int64
	}{
		{
			name: "expense",
			postings: []map[string]any{
				apitest.Posting(f.checking, -12000), apitest.Posting(f.food, 12000),
			},
			category: f.transport, before: "Food", after: "Transport",
			categoryIdx: 1, wantPostings: []int64{-12000, 12000},
		},
		{
			name: "income",
			postings: []map[string]any{
				apitest.Posting(f.salary, -50000), apitest.Posting(f.checking, 50000),
			},
			category: f.interestIncome, before: "Salary", after: "Interest income",
			categoryIdx: 0, wantPostings: []int64{-50000, 50000},
		},
	}
	for _, c := range cases {
		id := f.h.Record("2026-10-20", c.postings...)
		args := map[string]any{
			"transaction_id": id, "action": "correct", "category_id": c.category, "reason": "fix",
		}

		p := previewTool(t, f.h, "change_transaction", args)

		want := tool.Change{
			Field: "category", Before: tool.TextValue(c.before), After: tool.TextValue(c.after),
		}
		if len(p.Changes) != 1 || p.Changes[0] != want {
			t.Fatalf("%s: preview = %+v", c.name, p.Changes)
		}

		var out writeOut
		toolOutput(t, f.h, "change_transaction", args, &out)

		got := f.h.Transaction(id)
		if got.Version != 2 || got.Postings[c.categoryIdx].AccountID != c.category ||
			!slices.Equal(postingAmounts(t, f.h, id), c.wantPostings) {
			t.Errorf("%s: transaction = %+v", c.name, got)
		}
	}
}

func TestChangeTransactionCorrectCategoryRefused(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	id := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.checking, -12000),
		apitest.Posting(f.food, 12000),
	)
	transfer := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.checking, -5000),
		apitest.Posting(f.emergency, 5000),
	)
	base := func(extra map[string]any) map[string]any {
		args := map[string]any{
			"transaction_id": id, "action": "correct", "category_id": f.transport, "reason": "x",
		}
		maps.Copy(args, extra)

		return args
	}

	cases := []struct {
		name, field string
		args        map[string]any
	}{
		{"not a category", "category_id", base(map[string]any{"category_id": f.wallet})},
		{
			"with splits",
			"category_id",
			base(map[string]any{"amount": "120.00", "splits": []map[string]any{
				{
					"to_account_id": f.food,
					"amount":        "60.00",
				},
				{"to_account_id": f.transport, "amount": "60.00"},
			}}),
		},
		{"with to_account_id", "category_id", base(map[string]any{"to_account_id": f.health})},
		{"with from_account_id", "category_id", base(map[string]any{"from_account_id": f.wallet})},
		{
			"no category side", "category_id",
			base(map[string]any{"transaction_id": transfer}),
		},
	}
	for _, c := range cases {
		f.h.ExpectToolError(f.h.Tool("change_transaction", c.args), "invalid_arguments", c.field)

		if e := previewToolError(
			t,
			f.h,
			"change_transaction",
			c.args,
		); e.Code != "invalid_arguments" {
			t.Errorf("%s: preview error = %+v", c.name, e)
		}
	}

	if v := f.h.Transaction(id).Version; v != 1 {
		t.Errorf("version = %d after refused corrections", v)
	}
}

// AQ1, AQ2: one call corrects the description, the payee and the category; its inverse restores
// the version before.
func TestChangeTransactionCorrectsDescriptionPayeeAndCategory(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	id := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.checking, -12000),
		apitest.Posting(f.food, 12000),
	)
	args := map[string]any{
		"transaction_id": id, "action": "correct", "reason": "details",
		"description": "Bus pass", "payee_name": "City Transit", "category_id": f.transport,
	}

	p := previewTool(t, f.h, "change_transaction", args)
	for _, field := range []string{"description", "payee", "category"} {
		if !slices.ContainsFunc(p.Changes, func(c tool.Change) bool { return c.Field == field }) {
			t.Errorf("preview lacks %s: %+v", field, p.Changes)
		}
	}

	var done json.RawMessage
	toolOutput(t, f.h, "change_transaction", args, &done)

	got := f.h.Transaction(id)
	if got.Description != "Bus pass" || got.Postings[1].AccountID != f.transport {
		t.Fatalf("transaction = %+v", got)
	}

	name, inverse := inverseOf(t, f.h, "change_transaction", args, done)
	if name != "restore_transaction" {
		t.Fatalf("inverse = %s %s", name, inverse)
	}

	var restored restoreOut
	toolOutput(t, f.h, name, inverse, &restored)

	if got = f.h.Transaction(
		id,
	); got.Description == "Bus pass" ||
		got.Postings[1].AccountID != f.food {
		t.Errorf("after restore = %+v", got)
	}
}

// AQ2: a payee of the book is used whatever the case of its name; no payee is created.
func TestChangeTransactionPayeeNameUsesExistingPayee(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	payee := newPayee(t, f.h, "Padaria")
	id := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.checking, -100),
		apitest.Posting(f.food, 100),
	)
	args := map[string]any{
		"transaction_id": id, "action": "correct", "reason": "payee", "payee_name": "  PADARIA ",
	}

	p := previewTool(t, f.h, "change_transaction", args)
	if want := tool.TextValue("Padaria"); len(p.Changes) != 1 || p.Changes[0].Field != "payee" ||
		p.Changes[0].After != want {
		t.Fatalf("preview = %+v", p.Changes)
	}

	var out writeOut
	toolOutput(t, f.h, "change_transaction", args, &out)

	names := payeeNames(t, f.h)
	if len(names) != 1 || names[payee] != "Padaria" || searchPayeeName(t, f, id) != "Padaria" {
		t.Errorf("payees = %v", names)
	}
}

// AQ2: the preview creates nothing; the run creates the payee and writes it.
func TestChangeTransactionPayeeNameCreatesOnRun(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	id := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.checking, -100),
		apitest.Posting(f.food, 100),
	)
	args := map[string]any{
		"transaction_id": id, "action": "correct", "reason": "payee", "payee_name": "Mercado Sul",
	}

	p := previewTool(t, f.h, "change_transaction", args)
	if want := tool.TextValue(
		"Mercado Sul",
	); len(p.Changes) != 1 ||
		p.Changes[0].Field != "payee" ||
		p.Changes[0].After != want {
		t.Fatalf("preview = %+v", p.Changes)
	}

	if names := payeeNames(t, f.h); len(names) != 0 {
		t.Fatalf("preview created payees %v", names)
	}

	var out writeOut
	toolOutput(t, f.h, "change_transaction", args, &out)

	names := payeeNames(t, f.h)
	if len(names) != 1 || !slices.Contains(slices.Collect(maps.Values(names)), "Mercado Sul") ||
		searchPayeeName(t, f, id) != "Mercado Sul" {
		t.Errorf("payees = %v", names)
	}
}

func TestChangeTransactionPayeeNameRefused(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	payee := newPayee(t, f.h, "Padaria")
	id := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.checking, -100),
		apitest.Posting(f.food, 100),
	)
	args := map[string]any{
		"transaction_id": id, "action": "correct", "reason": "x",
		"payee_name": "Other", "payee_id": payee,
	}

	f.h.ExpectToolError(f.h.Tool("change_transaction", args), "invalid_arguments", "payee_name")

	if e := previewToolError(t, f.h, "change_transaction", args); e.Code != "invalid_arguments" {
		t.Errorf("preview error = %+v", e)
	}

	if names := payeeNames(t, f.h); len(names) != 1 {
		t.Errorf("payees = %v", names)
	}
}

func TestRecordTransactionPayeeName(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	args := map[string]any{
		"date": "2026-10-23", "description": "Bread", "amount": "8.50",
		"from_account_id": f.checking, "to_account_id": f.food, "payee_name": "Padaria Central",
	}

	p := previewTool(t, f.h, "record_transaction", args)

	want := tool.Change{Field: "payee", After: tool.TextValue("Padaria Central")}
	if !slices.Contains(p.Changes, want) {
		t.Fatalf("preview = %+v", p.Changes)
	}

	if names := payeeNames(t, f.h); len(names) != 0 {
		t.Fatalf("preview created payees %v", names)
	}

	var out writeOut
	toolOutput(t, f.h, "record_transaction", args, &out)

	if names := payeeNames(
		t,
		f.h,
	); len(names) != 1 ||
		searchPayeeName(t, f, out.TransactionID) != "Padaria Central" {
		t.Errorf("payees = %v", names)
	}

	// The same name in another case reuses the payee.
	args["payee_name"] = "padaria central"
	toolOutput(t, f.h, "record_transaction", args, &out)

	if names := payeeNames(t, f.h); len(names) != 1 {
		t.Errorf("payees = %v", names)
	}

	args["payee_id"] = newPayee(t, f.h, "Other")
	f.h.ExpectToolError(f.h.Tool("record_transaction", args), "invalid_arguments", "payee_name")
}

func searchPayeeName(t *testing.T, f fixture, id string) string {
	t.Helper()

	var search searchOutput
	toolOutput(t, f.h, "search_transactions", map[string]any{"account_id": f.checking}, &search)

	for _, tx := range search.Transactions {
		if tx.ID == id {
			return tx.PayeeName
		}
	}

	t.Fatalf("transaction %s not found in %+v", id, search)

	return ""
}

// An installment purchase takes payee_name as payee_id and refuses category_id.
func TestChangeTransactionInstallmentPayeeNameAndCategory(t *testing.T) {
	t.Parallel()
	c := newCardSetup(t, "2026-10-25")
	id := toolInstallmentPurchase(t, c, "2026-10-20", "1000.00", 3)
	category := c.h.Account("Leisure", "expense", "", nil)
	args := map[string]any{
		"transaction_id": id, "action": "correct", "reason": "x", "category_id": category,
	}

	c.h.ExpectToolError(c.h.Tool("change_transaction", args), "invalid_arguments", "category_id")

	delete(args, "category_id")
	args["payee_name"] = "Loja Nova"

	var out writeOut
	toolOutput(t, c.h, "change_transaction", args, &out)

	if got := c.h.Transaction(id); got.Version != 2 || len(payeeNames(t, c.h)) != 1 {
		t.Errorf("transaction = %+v, payees = %v", got, payeeNames(t, c.h))
	}
}
