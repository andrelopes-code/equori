package ledger_test

import (
	"net/http"
	"strings"
	"testing"
)

const costsRule = "ask the user for the fees of the brokerage note"

// A274 TC12, TC13: a buy or a sell needs fees or the mark; an opening needs neither.
func TestRecordInvestmentAsksForCosts(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	held := f.costsPendingBuy(t)

	tests := []struct {
		name      string
		kind      string
		extra     map[string]any
		wantError bool
	}{
		{name: "buy without fees", kind: "buy", wantError: true},
		{name: "buy with the mark", kind: "buy", extra: map[string]any{"costs_pending": true}},
		{name: "buy with fees", kind: "buy", extra: map[string]any{"fees": "0.25"}},
		{name: "buy with fees of zero", kind: "buy", extra: map[string]any{"fees": "0"}},
		{name: "sell without fees", kind: "sell", wantError: true},
		{
			name: "correction without fees",
			kind: "buy",
			extra: map[string]any{
				"transaction_id": held.ID,
				"reason":         "wrong price",
			},
			wantError: true,
		},
		{name: "opening without fees", kind: "opening"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			args := f.petr4ToolArgs("2026-11-10", tt.extra)
			args["kind"] = tt.kind

			if tt.wantError {
				r := f.h.Tool("record_investment", args)
				f.h.ExpectToolError(r, "invalid_arguments", "fees")

				if !strings.Contains(string(r.Content), costsRule) {
					t.Fatalf("error = %s, want the rule %q", r.Content, costsRule)
				}

				return
			}

			previewTool(t, f.h, "record_investment", args)
		})
	}
}

// A274 TC12: the mark set through the tool reaches the stored trade.
func TestRecordInvestmentStoresCostsPending(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	args := f.petr4ToolArgs("2026-11-10", map[string]any{"kind": "buy", "costs_pending": true})

	var out investmentOut
	toolOutput(t, f.h, "record_investment", args, &out)

	f.expectCostsPending(t, out.TransactionID)
}

// A274 TC14: kind costs sets the fees of the whole note and clears the mark.
func TestRecordInvestmentCostsKind(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	note := f.costsPendingNote(t)
	args := map[string]any{
		"kind":           "costs",
		"transaction_id": note.Transactions[0].ID,
		"fees":           "0.40",
	}

	p := previewTool(t, f.h, "record_investment", args)
	if p.Action != "record_investment.costs" || fieldsOf(p)["fees"] != "0.40" {
		t.Fatalf("preview = %+v", p)
	}

	var out investmentOut
	toolOutput(t, f.h, "record_investment", args, &out)

	for i, want := range []int64{-100010, -300030} {
		got := amountsByAccount(f.h.Transaction(note.Transactions[i].ID))
		if got[f.cash] != want {
			t.Fatalf("cash of trade %d = %d, want %d", i, got[f.cash], want)
		}
	}

	f.expectCostsPending(t)

	f.h.ExpectToolError(
		f.h.Tool("record_investment", map[string]any{
			"kind": "costs", "transaction_id": note.Transactions[0].ID,
		}),
		"invalid_arguments",
		"fees",
	)
}

func TestRecordBrokerageNoteAsksForCosts(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	order := map[string]any{
		"side": "buy", "instrument": "PETR4", "quantity": "100", "unit_price": "10.00",
	}
	args := f.noteToolArgs(order)
	delete(args, "fees")

	f.h.ExpectToolError(f.h.Tool("record_brokerage_note", args), "invalid_arguments", "fees")

	args["costs_pending"] = true

	var out struct {
		TransactionIDs []string `json:"transaction_ids"`
	}
	toolOutput(t, f.h, "record_brokerage_note", args, &out)

	f.expectCostsPending(t, out.TransactionIDs...)
}

// A274 TC12: a note whose costs are zero by fact states them as 0.
func TestRecordBrokerageNoteTakesZeroFees(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	order := map[string]any{
		"side": "buy", "instrument": "PETR4", "quantity": "100", "unit_price": "10.00",
	}
	args := f.noteToolArgs(order)
	args["fees"] = "0"

	previewTool(t, f.h, "record_brokerage_note", args)
}

func TestSearchTransactionsCostsPending(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	marked := f.costsPendingBuy(t)
	f.h.MustDo(
		http.MethodPost,
		"/api/v1/trades",
		f.petr4Body("buy", "2026-11-10", 50, "10.00"),
		http.StatusCreated,
		nil,
	)

	var got struct {
		Transactions []struct {
			ID string `json:"id"`
		} `json:"transactions"`
	}
	toolOutput(t, f.h, "search_transactions", map[string]any{"costs_pending": true}, &got)

	if len(got.Transactions) != 1 || got.Transactions[0].ID != marked.ID {
		t.Fatalf("transactions = %+v, want only %s", got.Transactions, marked.ID)
	}
}
