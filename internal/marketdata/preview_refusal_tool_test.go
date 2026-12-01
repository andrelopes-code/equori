package marketdata_test

import (
	"encoding/json"
	"net/http"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/platform/auth"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// ADR 041 R3: Market data is not rehearsed, so each preview checks the refusals of its call: a
// security an account holds, and payments outside the term of the security.
func TestPreviewMeetsTheRefusalsOfTheCall(t *testing.T) {
	t.Parallel()
	h := apitest.New(t)
	h.MustDo(http.MethodPost, "/api/v1/instruments", mxrf11(), http.StatusCreated, nil)
	xp := h.Account("XP", "asset", "brokerage", map[string]any{"currency": "BRL"})
	h.Account(
		"XP MXRF11",
		"asset",
		"brokerage",
		map[string]any{"parent_id": xp, "currency": "MXRF11"},
	)
	defineFixedIncome(t, h, "CRIXPTO")
	toolOutput(t, h, "manage_instrument", map[string]any{
		"action":      "set_terms",
		"code":        "CRIXPTO",
		"issued_on":   "2026-01-02",
		"matures_on":  "2027-01-04",
		"face_value":  "1000.00",
		"index_id":    "ipca",
		"spread_bp":   650,
		"day_count":   "bus252",
		"calendar_id": "br_banking",
	}, &struct{}{})

	r := h.Upload(
		"/api/v1/assistant/files",
		"precos.csv",
		[]byte("instrument,quote_instrument,date,value\nZZZZ11,BRL,2026-11-02,9.00\n"),
	)
	if r.Status != http.StatusCreated {
		t.Fatalf("upload status %d: %s", r.Status, r.Body)
	}

	var file struct {
		ID string `json:"id"`
	}
	r.Decode(t, &file)

	cases := []struct {
		name, tool string
		args       map[string]any
	}{
		{"a price of an unknown security", "import_price_file",
			map[string]any{"file_id": file.ID}},
		{"a symbol of no source", "manage_instrument",
			map[string]any{"action": "edit", "code": "MXRF11", "symbols": []any{"nope=X"}}},
		{"a history from the future", "manage_instrument",
			map[string]any{"action": "request_history", "code": "MXRF11", "from": "2099-01-01"}},
		{"delete a security in use", "manage_instrument",
			map[string]any{"action": "delete", "code": "MXRF11"}},
		{"a payment after maturity", "set_payment_schedule",
			map[string]any{"code": "CRIXPTO", "payments": []any{map[string]any{
				"pays_on": "2028-01-03", "amortization_bp": 0, "pays_interest": true,
			}}}},
	}
	for _, c := range cases {
		b, err := json.Marshal(c.args)
		if err != nil {
			t.Fatal(err)
		}

		_, got, err := h.App.Tools.Preview(
			h.WithIdentity("owner@example.com", auth.RoleOwner),
			c.tool,
			b,
		)
		if err != nil {
			t.Fatal(err)
		}

		call := h.Tool(c.tool, c.args)

		if code(t, got) != code(t, call) || !call.IsError {
			t.Errorf("%s: preview = %s, call = %s", c.name, got.Content, call.Content)
		}
	}
}

func code(t *testing.T, r tool.Result) string {
	t.Helper()

	if !r.IsError {
		return ""
	}

	var e tool.Error
	if err := json.Unmarshal(r.Content, &e); err != nil {
		t.Fatal(err)
	}

	return e.Code
}
