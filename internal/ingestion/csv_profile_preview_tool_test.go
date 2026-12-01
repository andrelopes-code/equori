package ingestion_test

import (
	"encoding/json"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/platform/auth"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// ADR 041 R3: the preview of save_csv_profile meets the refusals of the profile: no amount
// column, an unknown encoding, and an account of no book.
func TestSaveCSVProfilePreviewMeetsTheCall(t *testing.T) {
	t.Parallel()
	h := apitest.New(t)
	checking := h.Account("Itaú checking", "asset", "checking", nil)
	profile := func(change map[string]any) map[string]any {
		args := map[string]any{
			"account_id":         checking,
			"delimiter":          "semicolon",
			"date_column":        "Data",
			"date_layout":        "DD/MM/YYYY",
			"amount_column":      "Valor",
			"decimal_separator":  ",",
			"description_column": "Histórico",
		}
		for k, v := range change {
			args[k] = v
		}

		return args
	}

	for _, args := range []map[string]any{
		profile(map[string]any{"amount_column": ""}),
		profile(map[string]any{"encoding": "klingon"}),
		profile(map[string]any{"account_id": "019ad000-0000-7000-8000-000000000000"}),
	} {
		b, err := json.Marshal(args)
		if err != nil {
			t.Fatal(err)
		}

		_, got, err := h.App.Tools.Preview(
			h.WithIdentity("owner@example.com", auth.RoleOwner),
			"save_csv_profile",
			b,
		)
		if err != nil {
			t.Fatal(err)
		}

		call := h.Tool("save_csv_profile", args)

		var want, have tool.Error
		if !call.IsError || json.Unmarshal(call.Content, &want) != nil {
			t.Fatalf("call = %s", call.Content)
		}

		if !got.IsError || json.Unmarshal(got.Content, &have) != nil || have.Code != want.Code {
			t.Errorf("preview = %s, call = %s", got.Content, call.Content)
		}
	}
}
