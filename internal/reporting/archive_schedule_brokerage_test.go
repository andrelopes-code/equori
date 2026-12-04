package reporting_test

import (
	"net/http"
	"slices"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
)

// S809 (A278, SB8): a savings schedule leaves the archive and comes back with the brokerage it
// funds.
func TestS809ArchiveKeepsTheScheduleBrokerage(t *testing.T) {
	t.Parallel()
	source := apitest.New(t, apitest.Today("2026-10-26"))
	checking := source.Account("Checking", "asset", "checking", nil)
	inter := source.Account("Inter", "asset", "checking", nil)
	broker := source.Account("Broker", "asset", "brokerage", nil)
	source.MustDo(http.MethodPost, "/api/v1/schedules", map[string]any{
		"kind":           "savings",
		"account_id":     checking,
		"counterpart_id": inter,
		"brokerage_id":   broker,
		"description":    "Contribution",
		"amount":         apitest.BRL(100000),
		"recurrence": map[string]any{
			"frequency": "monthly", "interval": 1, "day_of_month": 20, "start": "2026-11-20",
		},
	}, http.StatusCreated, nil)

	target := apitest.New(t, apitest.Today("2026-10-26"))

	if r := target.Upload(importPath, "a.zip", export(t, source)); r.Status != http.StatusOK {
		t.Fatalf("import = %d: %s", r.Status, r.Body)
	}

	got := target.Rows(
		`SELECT s.description || ' ' || a.name FROM planning_schedule s
		JOIN ledger_account a ON a.id = s.brokerage_id`,
	)
	if want := []string{"Contribution Broker"}; !slices.Equal(got, want) {
		t.Errorf("schedules = %q, want %q", got, want)
	}
}
