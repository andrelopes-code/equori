package ledger_test

import (
	"encoding/json"
	"testing"

	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// ADR 041 R3: record_fixed_income is not rehearsed, since a new contract is defined in Market data
// first; its preview runs the application in a dry run that stops there, and meets the refusals of
// a contribution.
func TestRecordFixedIncomePreviewMeetsTheCall(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)

	var out fixedIncomeToolOut
	toolOutput(t, f.h, "record_fixed_income", f.fixedIncomeToolArgs(), &out)

	other := f.h.Account("Corretora B", "asset", "brokerage", nil)

	for _, contribution := range []map[string]any{
		{
			"brokerage_id": f.xp, "cash_account_id": f.cash, "applied_on": "2026-02-01",
			"amount": "100.00", "instrument": out.Instrument,
		},
		{
			"brokerage_id": other, "applied_on": "2026-03-10",
			"amount": "100.00", "instrument": out.Instrument,
		},
	} {
		got := previewToolError(t, f.h, "record_fixed_income", contribution)
		call := f.h.Tool("record_fixed_income", contribution)

		var want tool.Error
		if !call.IsError || json.Unmarshal(call.Content, &want) != nil || got.Code != want.Code {
			t.Errorf("preview = %+v, call = %s", got, call.Content)
		}
	}
}
