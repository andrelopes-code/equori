package ledger_test

import (
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
)

// ADR 041: the preview of a ledger write tool meets each refusal of its call, which the audit of
// 2026-12-01 found missing from the hand-written previews.
func TestPreviewMeetsTheRefusalsOfTheCall(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-11-05"))
	f.h.Record("2026-10-15", apitest.Posting(f.checking, 5000), apitest.Posting(f.salary, -5000))

	cases := []struct {
		name, tool, code string
		args             map[string]any
	}{
		{"base currency of a book in use", "set_base_currency", "settings_locked",
			map[string]any{"base_currency": "USD"}},
		{"balance at a future date", "reconcile_account", "validation_failed",
			map[string]any{
				"action": "record_balance", "account_id": f.checking,
				"date": "2026-11-06", "amount": "50.00",
			}},
		{"close an account with a balance", "manage_accounts_and_payees", "account_not_empty",
			map[string]any{"action": "close_account", "account_id": f.checking}},
	}
	for _, c := range cases {
		if e := previewToolError(t, f.h, c.tool, c.args); e.Code != c.code {
			t.Errorf("%s: error = %+v", c.name, e)
		}
	}
}

// ADR 041 R1: the rehearsal of an accepted call keeps nothing.
func TestPreviewRehearsalKeepsNothing(t *testing.T) {
	t.Parallel()
	f := newFixture(t, apitest.Today("2026-11-05"))
	args := map[string]any{
		"date":            "2026-11-04",
		"description":     "Lunch",
		"amount":          "30.00",
		"from_account_id": f.checking,
		"to_account_id":   f.food,
	}

	previewTool(t, f.h, "record_transaction", args)

	var out struct {
		Transactions []struct{} `json:"transactions"`
	}
	toolOutput(t, f.h, "search_transactions", map[string]any{"query": "Lunch"}, &out)

	if len(out.Transactions) != 0 {
		t.Errorf("transactions after a preview = %d", len(out.Transactions))
	}
}
