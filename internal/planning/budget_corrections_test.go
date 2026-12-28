package planning_test

import (
	"net/http"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
)

// S815: an amount is set in any month: it replaces the version of its month, an end included,
// or adds one, and the other versions stay (budget corrections BC1).
func TestS815AmountOfAnyMonth(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-12-28")
	food := f.h.Account("Food", "expense", "", nil)
	id := f.budget(food, 180000, "2026-10", true)
	f.addAmount(id, "2026-12", 200000)

	f.addAmount(id, "2026-12", 250000)
	f.addAmount(id, "2026-11", 100000)
	f.addAmount(id, "2026-09", 150000)

	checkVersions(
		t,
		f.budgetVersions(id),
		"2026-09 150000",
		"2026-10 180000",
		"2026-11 100000",
		"2026-12 250000",
	)
	checkProgress(t, f.progress(id, "2026-11"), 100000, 330000, 0, 430000)
	checkProgress(t, f.progress(id, "2026-12"), 250000, 430000, 0, 680000)

	f.endBudget(id, "2027-02")
	f.addAmount(id, "2027-02", 90000)

	if got := f.progress(id, "2027-02").Planned.Amount; got != 90000 {
		t.Errorf("planned of the month of the end = %d, want 90000", got)
	}
}

// S816: the plan of a past month is saved and changes that month up to the next version (BC2).
func TestS816PlanOfAPastMonth(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-12-28")
	food := f.h.Account("Food", "expense", "", nil)
	id := f.budget(food, 180000, "2026-10", false)
	f.addAmount(id, "2026-12", 200000)

	got := f.savePlan("2026-11", map[string]any{
		"source":  "average_income",
		"amounts": amounts(food, apitest.BRL(120000)),
	})

	if got.Planned.Amount != 120000 {
		t.Errorf("planned of november = %d, want 120000", got.Planned.Amount)
	}

	checkVersions(t, f.budgetVersions(id), "2026-10 180000", "2026-11 120000", "2026-12 200000")
}

// S817: a budget ends from a past month (BC3).
func TestS817EndFromAPastMonth(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-12-28")
	food := f.h.Account("Food", "expense", "", nil)
	id := f.budget(food, 180000, "2026-10", false)

	checkVersions(t, f.endBudget(id, "2026-11"), "2026-10 180000", "2026-11 ended")
	checkProgress(t, f.progress(id, "2026-10"), 180000, 0, 0, 180000)
	f.h.ExpectProblem(
		f.h.Do(http.MethodGet, "/api/v1/budgets/"+id+"/progress?month=2026-12", nil),
		http.StatusUnprocessableEntity,
		"validation_failed",
		"month",
	)
}

// S818: the preview of an amount states the amount in force in its month (S4).
func TestS818PreviewStatesTheAmountOfItsMonth(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-12-28")
	food := f.h.Account("Food", "expense", "", nil)
	id := f.budget(food, 180000, "2026-10", false)
	f.addAmount(id, "2026-12", 200000)

	for _, tt := range []struct{ month, before string }{
		{"2026-11", "1800.00"},
		{"2026-12", "2000.00"},
		{"2026-09", ""},
	} {
		p, r := preview(t, f.h, "manage_budget_or_goal", map[string]any{
			"action":    "set_budget_amount",
			"budget_id": id,
			"amount":    "1200.00",
			"month":     tt.month,
		})
		if r.IsError {
			t.Fatalf("preview of %s = error %s", tt.month, r.Content)
		}

		if got := p.Changes[1].Before.Amount; got != tt.before {
			t.Errorf("amount before in %s = %q, want %q", tt.month, got, tt.before)
		}
	}
}
