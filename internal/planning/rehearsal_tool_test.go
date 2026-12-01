package planning_test

import (
	"encoding/json"
	"testing"

	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// ADR 041: the preview of a planning write tool meets each refusal of its call, which the audit
// of 2026-12-01 found missing from the hand-written previews.
func TestPreviewMeetsTheRefusalsOfTheCall(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-01")
	schedule := f.rentSchedule()
	budget := map[string]any{
		"action": "create_budget", "category_id": f.rent, "amount": "100.00", "month": "2026-11",
	}
	toolOutput(t, f.h, "manage_budget_or_goal", budget, &struct{}{})

	cases := []struct {
		name, tool, code string
		args             map[string]any
	}{
		{"a second budget of a category", "manage_budget_or_goal", "budget_exists", budget},
		{"remove the only terms", "manage_schedule", "terms_first",
			map[string]any{"action": "remove_terms", "schedule_id": schedule}},
	}
	for _, c := range cases {
		_, r := preview(t, f.h, c.tool, c.args)

		var e tool.Error
		if err := json.Unmarshal(r.Content, &e); err != nil || !r.IsError || e.Code != c.code {
			t.Errorf("%s: result = %s", c.name, r.Content)
		}
	}
}
