package planning_test

import (
	"net/http"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
)

// RR7: 100 MXRF11 bought on 2025-11-21 at 10.00 and priced on that day only. The closing of
// 2026-11-12 values them with a price 356 days old, so the trailing return of 0 is approximate;
// a price on 2026-11-12 makes it exact.
func TestGoalTrailingReturnApproximate(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-12")
	f.h.MustDo(http.MethodPost, "/api/v1/instruments", map[string]any{
		"code": "MXRF11", "type": "reit", "scale": 0, "name": "MXRF11",
		"quote_currency": "BRL", "exchange": "BVMF",
	}, http.StatusCreated, nil)

	var inst struct {
		ID string `json:"id"`
	}
	f.h.MustDo(http.MethodPost, "/api/v1/institutions",
		map[string]string{"name": "XP"}, http.StatusCreated, &inst)

	xp := f.h.Account("XP", "asset", "brokerage",
		map[string]any{"institution_id": inst.ID, "currency": "BRL"})
	child := func(name, currency string) string {
		return f.h.Account(name, "asset", "brokerage", map[string]any{
			"institution_id": inst.ID, "parent_id": xp, "currency": currency,
		})
	}
	cash, fund := child("XP cash", "BRL"), child("XP MXRF11", "MXRF11")

	f.h.Record("2025-11-20", apitest.Posting(f.checking, -100000), apitest.Posting(cash, 100000))
	f.h.MustDo(http.MethodPost, "/api/v1/trades", map[string]any{
		"account_id": fund, "cash_account_id": cash, "side": "buy", "date": "2025-11-21",
		"quantity":   map[string]any{"amount": 100, "currency": "MXRF11"},
		"unit_price": "10.00",
	}, http.StatusCreated, nil)

	price := func(date string) {
		f.h.MustDo(http.MethodPost, "/api/v1/prices", map[string]any{
			"instrument": "MXRF11", "quote_instrument": "BRL", "date": date, "value": "10.00",
		}, http.StatusCreated, nil)
	}
	price("2025-11-21")

	goal := f.goal("Fund", 1000000, xp)
	approximate := func() bool {
		t.Helper()
		f.h.Dispatch()

		var got goalView
		f.h.MustDo(http.MethodGet, "/api/v1/goals/"+goal.ID, nil, http.StatusOK, &got)

		if got.TrailingReturn == nil || got.TrailingReturn.AnnualBP != 0 {
			t.Fatalf("trailing return = %+v", got.TrailingReturn)
		}

		return got.TrailingReturn.Approximate
	}

	if !approximate() {
		t.Fatalf("a closing priced 356 days earlier is not approximate")
	}

	price("2026-11-12")

	if approximate() {
		t.Fatalf("a closing priced on its day is approximate")
	}
}
