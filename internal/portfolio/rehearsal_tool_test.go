package portfolio_test

import (
	"encoding/json"
	"testing"

	"github.com/andrelopes-code/equori/internal/platform/auth"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// ADR 041 R3: the preview of save_contribution_plan meets the refusal of its call for a member
// the catalog does not hold.
func TestSaveContributionPlanPreviewMeetsTheCall(t *testing.T) {
	t.Parallel()
	f := newContributionFixture(t)
	args := f.plan(0)
	delete(args, "amount")
	args["classes"] = []any{contributionClass("Equities", 10000, instrumentMember("ZZZZ11"))}

	b, err := json.Marshal(args)
	if err != nil {
		t.Fatal(err)
	}

	_, r, err := f.h.App.Tools.Preview(
		f.h.WithIdentity("owner@example.com", auth.RoleOwner),
		"save_contribution_plan",
		b,
	)
	if err != nil {
		t.Fatal(err)
	}

	call := f.h.Tool("save_contribution_plan", args)

	var want, got tool.Error
	if !call.IsError || json.Unmarshal(call.Content, &want) != nil {
		t.Fatalf("call = %s", call.Content)
	}

	if !r.IsError || json.Unmarshal(r.Content, &got) != nil || got.Code != want.Code {
		t.Errorf("preview = %s, call = %s", r.Content, call.Content)
	}
}
