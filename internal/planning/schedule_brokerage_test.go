package planning_test

import (
	"net/http"
	"slices"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
)

// S806: a savings schedule between two checking accounts that names the brokerage it funds counts
// as savings and as a brokerage contribution; without the brokerage it counts nothing (A278, SB2).
func TestS806SavingsScheduleFundsABrokerage(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-12")
	inter := f.h.Account("Inter", "asset", "checking", nil)
	broker := f.h.Account("Broker", "asset", "brokerage", nil)
	funding := f.schedule(
		"savings",
		f.checking,
		inter,
		100000,
		monthly("2026-11-20", 20, ""),
		map[string]any{"brokerage_id": broker},
	)
	plain := f.schedule("savings", f.checking, inter, 30000, monthly("2026-11-21", 21, ""), nil)

	got := f.plan("2026-11")

	if got.Savings.Amount != 100000 || amountOf(got.SavingsBrokerage) != 100000 {
		t.Errorf("plan = savings %d brokerage %d, want 100000 100000",
			got.Savings.Amount, amountOf(got.SavingsBrokerage))
	}

	if m := f.moves(funding); m != "spending>savings" {
		t.Errorf("moves with brokerage = %q, want spending>savings", m)
	}

	if m := f.moves(plain); m != "spending>spending" {
		t.Errorf("moves without brokerage = %q, want spending>spending", m)
	}

	var view struct {
		BrokerageID string `json:"brokerage_id"`
	}
	f.h.MustDo(http.MethodGet, "/api/v1/schedules/"+funding, nil, http.StatusOK, &view)

	if view.BrokerageID != broker {
		t.Errorf("brokerage_id = %q, want %q", view.BrokerageID, broker)
	}
}

// S807: brokerage_id names an open top-level brokerage on a savings schedule without a goal
// (A278, SB1).
func TestS807BrokerageOfASchedule(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-12")
	inter := f.h.Account("Inter", "asset", "checking", nil)
	broker := f.h.Account("Broker", "asset", "brokerage", nil)
	cash := f.h.Account("Broker cash", "asset", "brokerage", map[string]any{"parent_id": broker})
	closed := f.h.Account("Old broker", "asset", "brokerage", nil)
	f.h.MustDo(
		http.MethodPost,
		"/api/v1/accounts/"+closed+"/close",
		map[string]any{"closed_on": "2026-11-01"},
		http.StatusOK,
		nil,
	)

	trip := f.h.Account("Trip", "asset", "savings", nil)
	goal := f.goal("Trip", 1000000, trip)

	cases := []struct {
		name                 string
		kind, counterpart    string
		brokerage, goalOfSch string
	}{
		{"transfer", "transfer", inter, broker, ""},
		{"checking", "savings", inter, inter, ""},
		{"holding", "savings", inter, cash, ""},
		{"closed", "savings", inter, closed, ""},
		{"unknown", "savings", inter, "01a1ccbe-7257-7fe6-8fc0-817ee8dc90ba", ""},
		{"with a goal", "savings", trip, broker, goal.ID},
	}
	for _, c := range cases {
		body := map[string]any{
			"kind": c.kind, "account_id": f.checking, "counterpart_id": c.counterpart,
			"description": c.name, "amount": apitest.BRL(1000),
			"recurrence":   monthly("2026-11-20", 20, ""),
			"brokerage_id": c.brokerage,
		}
		if c.goalOfSch != "" {
			body["goal_id"] = c.goalOfSch
		}

		r := f.h.Do(http.MethodPost, "/api/v1/schedules", body)

		f.h.ExpectProblem(r, http.StatusUnprocessableEntity, "validation_failed", "brokerage_id")
	}
}

// S808: PATCH sets brokerage_id, null clears it and an absent field keeps it (A278, SB4).
func TestS808ChangeTheBrokerageOfASchedule(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-12")
	inter := f.h.Account("Inter", "asset", "checking", nil)
	broker := f.h.Account("Broker", "asset", "brokerage", nil)
	schedule := f.schedule("savings", f.checking, inter, 100000, monthly("2026-11-20", 20, ""), nil)
	path := "/api/v1/schedules/" + schedule

	f.h.MustDo(http.MethodPatch, path, map[string]any{"brokerage_id": broker}, http.StatusOK, nil)

	if m := f.moves(schedule); m != "spending>savings" {
		t.Errorf("moves after set = %q, want spending>savings", m)
	}

	f.h.MustDo(http.MethodPatch, path, map[string]any{"description": "Pix"}, http.StatusOK, nil)

	if m := f.moves(schedule); m != "spending>savings" {
		t.Errorf("moves after a change without the field = %q, want spending>savings", m)
	}

	f.h.MustDo(http.MethodPatch, path, map[string]any{"brokerage_id": nil}, http.StatusOK, nil)

	if m := f.moves(schedule); m != "spending>spending" {
		t.Errorf("moves after clear = %q, want spending>spending", m)
	}

	r := f.h.Do(http.MethodPatch, path, map[string]any{"brokerage_id": inter})

	f.h.ExpectProblem(r, http.StatusUnprocessableEntity, "validation_failed", "brokerage_id")
}

// list_schedules returns the name of the brokerage a schedule funds (A278, SB6).
func TestListSchedulesBrokerage(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-12")
	inter := f.h.Account("Inter", "asset", "checking", nil)
	broker := f.h.Account("Broker", "asset", "brokerage", nil)
	f.schedule(
		"savings",
		f.checking,
		inter,
		130000,
		monthly("2026-11-20", 20, ""),
		map[string]any{"brokerage_id": broker},
	)
	f.schedule("savings", f.checking, inter, 10000, monthly("2026-11-21", 21, ""), nil)

	var got toolSchedules
	toolOutput(t, f.h, "list_schedules", map[string]any{}, &got)

	names := make([]string, len(got.Schedules))
	for i, s := range got.Schedules {
		names[i] = s.BrokerageName
	}

	if want := []string{"Broker", ""}; !slices.Equal(names, want) {
		t.Errorf("brokerage names = %q, want %q", names, want)
	}
}
