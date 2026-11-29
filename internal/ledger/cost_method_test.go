package ledger_test

import (
	"net/http"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/platform/locale"
)

// RR6: in a book of the United States a stock sale removes the oldest lots: 5 units cost 500.00,
// not the average 550.00; the next 10 units cost 5 × 100.00 + 5 × 120.00 = 1,100.00.
func TestStockSaleInTheUnitedStatesTakesTheOldestLot(t *testing.T) {
	t.Parallel()

	us := apitest.Profile{
		Name:   "united_states",
		Locale: locale.Locale{Language: "en", Region: "US"},
		Base:   "USD",
	}
	h := apitest.New(t, apitest.As(us))
	h.MustDo(http.MethodPost, "/api/v1/instruments", map[string]any{
		"code": "ACME", "type": "stock", "scale": 0, "name": "ACME",
		"quote_currency": "USD",
	}, http.StatusCreated, nil)

	var inst idOnly
	h.MustDo(http.MethodPost, "/api/v1/institutions",
		map[string]string{"name": "Broker"}, http.StatusCreated, &inst)

	broker := h.Account("Broker", "asset", "brokerage", map[string]any{"institution_id": inst.ID})
	child := func(name, currency string) string {
		return h.Account(name, "asset", "brokerage", map[string]any{
			"institution_id": inst.ID, "parent_id": broker, "currency": currency,
		})
	}
	cash, stock := child("Broker cash", "USD"), child("Broker ACME", "ACME")

	trade := func(side, date string, quantity int64, price string) lotSaleOut {
		var out lotSaleOut
		h.MustDo(http.MethodPost, "/api/v1/trades", map[string]any{
			"account_id": stock, "cash_account_id": cash, "side": side, "date": date,
			"quantity": units(quantity, "ACME"), "unit_price": price,
		}, http.StatusCreated, &out)

		return out
	}
	trade("buy", "2026-01-05", 10, "100.00")
	trade("buy", "2026-02-05", 10, "120.00")

	first := trade("sell", "2026-03-05", 5, "130.00")
	second := trade("sell", "2026-03-06", 10, "130.00")

	if first.Trade.Cost.Amount != 50000 || second.Trade.Cost.Amount != 110000 {
		t.Fatalf(
			"costs = %d, %d, want 50000, 110000",
			first.Trade.Cost.Amount,
			second.Trade.Cost.Amount,
		)
	}
}
