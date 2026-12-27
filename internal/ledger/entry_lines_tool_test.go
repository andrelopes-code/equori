package ledger_test

import (
	"maps"
	"net/http"
	"slices"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

func TestS812(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	args := map[string]any{
		"date":        "2026-10-23",
		"description": "Sofa",
		"amount":      "100.00",
		"sources": []map[string]any{
			{"from_account_id": f.checking, "amount": "70.00"},
			{"from_account_id": f.personal, "amount": "30.00"},
		},
		"to_account_id": f.housing,
	}

	p := previewTool(t, f.h, "record_transaction", args)

	wantLines := []tool.Line{
		brlLine("Nubank checking", "asset", "-70.00"),
		brlLine("Personal loan", "liability", "30.00"),
		brlLine("Housing", "expense", "100.00"),
	}
	if !slices.Equal(p.Lines, wantLines) {
		t.Errorf("lines = %+v, want %+v", p.Lines, wantLines)
	}

	var out writeOut
	toolOutput(t, f.h, "record_transaction", args, &out)

	want := []int64{-7000, -3000, 10000}
	if got := postingAmounts(t, f.h, out.TransactionID); !slices.Equal(got, want) {
		t.Errorf("postings = %v, want %v", got, want)
	}

	args["amount"] = "90.00"
	f.h.ExpectToolError(f.h.Tool("record_transaction", args), "invalid_arguments", "sources")
}

func TestS813(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	id := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.food, 12000),
		apitest.Posting(f.checking, -12000),
	)
	args := map[string]any{
		"transaction_id": id,
		"action":         "correct",
		"reason":         "two categories",
		"splits": []map[string]any{
			{"to_account_id": f.food, "amount": "80.00"},
			{"to_account_id": f.transport, "amount": "40.00"},
		},
	}

	p := previewTool(t, f.h, "change_transaction", args)

	wantLines := []tool.Line{
		brlLine("Nubank checking", "asset", "-120.00"),
		brlLine("Food", "expense", "80.00"),
		brlLine("Transport", "expense", "40.00"),
	}
	if !slices.Equal(p.Lines, wantLines) || p.Changes == nil || len(p.Changes) != 0 {
		t.Errorf("preview = %+v, want lines %+v and no field", p, wantLines)
	}

	var out writeOut
	toolOutput(t, f.h, "change_transaction", args, &out)

	want := []int64{-12000, 8000, 4000}
	if got := postingAmounts(t, f.h, id); out.Version != 2 || !slices.Equal(got, want) {
		t.Errorf("version %d, postings = %v, want 2 and %v", out.Version, got, want)
	}

	args["amount"] = "110.00"
	f.h.ExpectToolError(f.h.Tool("change_transaction", args), "invalid_arguments", "splits")
}

func TestS814(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-12-27"))
	held := f.h.Account("Income to recognize", "equity", "", nil)
	entry := func(date, from, to string) map[string]any {
		return map[string]any{
			"date":            date,
			"description":     "Vacation pay of January",
			"amount":          "2000.00",
			"from_account_id": from,
			"to_account_id":   to,
		}
	}
	out, back := entry("2026-12-09", held, f.salary), entry("2027-01-01", f.salary, held)

	wantOut := []tool.Line{
		brlLine("Income to recognize", "equity", "2000.00"),
		brlLine("Salary", "income", "-2000.00"),
	}
	if p := previewTool(t, f.h, "record_transaction", out); !slices.Equal(p.Lines, wantOut) {
		t.Errorf("lines of December = %+v, want %+v", p.Lines, wantOut)
	}

	wantBack := []tool.Line{
		brlLine("Salary", "income", "2000.00"),
		brlLine("Income to recognize", "equity", "-2000.00"),
	}
	if p := previewTool(t, f.h, "record_transaction", back); !slices.Equal(p.Lines, wantBack) {
		t.Errorf("lines of January = %+v, want %+v", p.Lines, wantBack)
	}

	var written writeOut
	toolOutput(t, f.h, "record_transaction", out, &written)
	toolOutput(t, f.h, "record_transaction", back, &written)

	if got := balanceOn(t, f.h, held, "2026-12-31"); got != -200000 {
		t.Errorf("balance on 2026-12-31 = %d, want -200000", got)
	}

	if got := balanceOn(t, f.h, held, "2027-01-01"); got != 0 {
		t.Errorf("balance on 2027-01-01 = %d, want 0", got)
	}
}

// A purchase, an income and a transfer state their effect with the names of their fields.
func TestRecordTransactionPlainEntryHasNoLines(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))

	for name, sides := range map[string][2]string{
		"purchase": {f.checking, f.food},
		"income":   {f.salary, f.checking},
		"transfer": {f.checking, f.emergency},
	} {
		p := previewTool(t, f.h, "record_transaction", map[string]any{
			"date":            "2026-10-23",
			"description":     name,
			"amount":          "10.00",
			"from_account_id": sides[0],
			"to_account_id":   sides[1],
		})
		if len(p.Lines) != 0 {
			t.Errorf("%s: lines = %+v, want none", name, p.Lines)
		}
	}
}

func TestRecordTransactionSourcesRefused(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	dollars := f.h.Account("Dollars", "asset", "wallet", map[string]any{"currency": "USD"})

	for _, tc := range map[string]struct {
		change map[string]any
		field  string
	}{
		"with from_account_id": {map[string]any{"from_account_id": f.checking}, "sources"},
		"with installments":    {map[string]any{"installments": 3}, "sources"},
		"with to_amount":       {map[string]any{"to_amount": "20.00"}, "sources"},
		"with fee":             {map[string]any{"fee": "1.00"}, "sources"},
		"with original_amount": {map[string]any{"original_amount": "20.00"}, "sources"},
		"to another currency":  {map[string]any{"to_account_id": dollars}, "sources"},
		"from another currency": {map[string]any{"sources": []map[string]any{
			{"from_account_id": dollars, "amount": "70.00"},
			{"from_account_id": f.checking, "amount": "30.00"},
		}}, "sources"},
		"without an origin": {map[string]any{"sources": nil}, "from_account_id"},
	} {
		args := map[string]any{
			"date":        "2026-10-23",
			"description": "Sofa",
			"amount":      "100.00",
			"sources": []map[string]any{
				{"from_account_id": f.checking, "amount": "70.00"},
				{"from_account_id": f.wallet, "amount": "30.00"},
			},
			"to_account_id": f.housing,
		}
		for k, v := range tc.change {
			args[k] = v
			if v == nil {
				delete(args, k)
			}
		}

		f.h.ExpectToolError(f.h.Tool("record_transaction", args), "invalid_arguments", tc.field)
	}
}

// A salary the bank imported as its net amount takes the gross amount and its deductions; the
// posting on the bank account stays as it is.
func TestChangeTransactionSplitsWithNewAmount(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	id := f.h.Record(
		"2026-10-05",
		apitest.Posting(f.checking, 300000),
		apitest.Posting(f.salary, -300000),
	)
	args := map[string]any{
		"transaction_id": id,
		"action":         "correct",
		"reason":         "payslip",
		"amount":         "4000.00",
		"splits": []map[string]any{
			{"to_account_id": f.checking, "amount": "3000.00"},
			{"to_account_id": f.taxes, "amount": "1000.00"},
		},
	}

	p := previewTool(t, f.h, "change_transaction", args)

	want := tool.Change{
		Field:  "amount",
		Before: tool.Value{Amount: "3000.00", Currency: "BRL"},
		After:  tool.Value{Amount: "4000.00", Currency: "BRL"},
	}
	if len(p.Changes) != 1 || p.Changes[0] != want || len(p.Lines) != 3 {
		t.Errorf("preview = %+v, want the change %+v and 3 lines", p, want)
	}

	var out writeOut
	toolOutput(t, f.h, "change_transaction", args, &out)

	wantPostings := []int64{-400000, 300000, 100000}
	if got := postingAmounts(t, f.h, id); !slices.Equal(got, wantPostings) {
		t.Errorf("postings = %v, want %v", got, wantPostings)
	}
}

func TestChangeTransactionSplitsRefused(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-10-23"))
	dollars := f.h.Account("Dollars", "asset", "wallet", map[string]any{"currency": "USD"})
	simple := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.checking, -10000),
		apitest.Posting(f.food, 10000),
	)
	twoOrigins := f.h.Record(
		"2026-10-20",
		apitest.Posting(f.checking, -6000),
		apitest.Posting(f.wallet, -4000),
		apitest.Posting(f.food, 10000),
	)

	for _, change := range map[string]map[string]any{
		"with to_account_id": {"to_account_id": f.food},
		"several origins":    {"transaction_id": twoOrigins},
		"another currency": {"splits": []map[string]any{
			{"to_account_id": f.food, "amount": "60.00"},
			{"to_account_id": dollars, "amount": "40.00"},
		}},
	} {
		args := map[string]any{
			"transaction_id": simple,
			"action":         "correct",
			"reason":         "x",
			"splits": []map[string]any{
				{"to_account_id": f.food, "amount": "60.00"},
				{"to_account_id": f.transport, "amount": "40.00"},
			},
		}
		maps.Copy(args, change)

		f.h.ExpectToolError(f.h.Tool("change_transaction", args), "invalid_arguments", "splits")
	}
}

func brlLine(name, class, amount string) tool.Line {
	return tool.Line{
		Name:   name,
		Class:  class,
		Amount: tool.Value{Amount: amount, Currency: "BRL"},
	}
}

// balanceOn returns the balance of an account at the end of date, in minor units.
func balanceOn(t *testing.T, h *apitest.Harness, account, date string) int64 {
	t.Helper()

	var out struct {
		Balance struct {
			Amount int64 `json:"amount"`
		} `json:"balance"`
	}
	h.MustDo(
		http.MethodGet,
		"/api/v1/accounts/"+account+"/balance?date="+date,
		nil,
		http.StatusOK,
		&out,
	)

	return out.Balance.Amount
}
