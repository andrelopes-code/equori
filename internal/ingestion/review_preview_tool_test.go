package ingestion_test

import (
	"encoding/json"
	"testing"

	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// ADR 041 R3: the review writes to the ledger, so it is not rehearsed; its preview checks the
// refusals that come from the movement and the confirmation.
func TestReviewInvestmentMovementPreviewMeetsTheCall(t *testing.T) {
	t.Parallel()
	f := newReviewFixture(t)
	inv := f.serve(
		"1000.00", "2026-02-10",
		pluggyMove("m-buy", "BUY", "2026-01-10", "1000.00"),
		pluggyMove("m-income", "INTEREST", "2026-02-10", "12.34"),
	)
	buy := inv.movement(t, "buy", "2026-01-10")
	income := inv.movement(t, "income", "2026-02-10")
	act := func(action, movement string, extra map[string]any) map[string]any {
		args := map[string]any{"action": action, "movement_id": movement}
		for k, v := range extra {
			args[k] = v
		}

		return args
	}

	cases := []struct {
		name string
		args map[string]any
	}{
		{"an application without a brokerage", act("confirm", buy.ID, nil)},
		{"an income before the application", act("confirm", income.ID, f.incomeBody())},
		{"an undo of a pending movement", act("undo", buy.ID, nil)},
	}
	for _, c := range cases {
		previewMeetsCall(t, f, c.name, c.args)
	}

	for _, args := range []map[string]any{
		act("confirm", buy.ID, f.applyBody()),
		act("confirm", income.ID, f.incomeBody()),
	} {
		toolOutput(t, f.h, "review_investment_movement", args, &struct{}{})
	}

	previewMeetsCall(t, f, "a second confirmation", act("confirm", buy.ID, f.applyBody()))
	previewMeetsCall(t, f, "an undo before a later confirmation", act("undo", buy.ID, nil))
}

// previewMeetsCall fails unless the call refuses args and the preview refuses them with its code.
func previewMeetsCall(t *testing.T, f reviewFixture, name string, args map[string]any) {
	t.Helper()

	_, got := preview(t, f.h, "review_investment_movement", args)
	call := f.h.Tool("review_investment_movement", args)

	var want, have tool.Error
	if !call.IsError || json.Unmarshal(call.Content, &want) != nil {
		t.Fatalf("%s: call = %s", name, call.Content)
	}

	if !got.IsError || json.Unmarshal(got.Content, &have) != nil || have.Code != want.Code {
		t.Errorf("%s: preview = %s, call = %s", name, got.Content, call.Content)
	}
}
