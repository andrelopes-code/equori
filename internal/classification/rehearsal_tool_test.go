package classification_test

import (
	"net/http"
	"testing"
)

// ADR 041: the preview of manage_rule meets the refusal of its call: a second alias with the
// pattern and match type of a stored one.
func TestPreviewMeetsTheRefusalsOfTheCall(t *testing.T) {
	t.Parallel()
	b := newBooks(t)

	var payee struct {
		ID string `json:"id"`
	}
	b.h.MustDo(
		http.MethodPost,
		"/api/v1/payees",
		map[string]string{"name": "Uber"},
		http.StatusCreated,
		&payee,
	)

	alias := map[string]any{
		"action":     "create_alias",
		"pattern":    "uber *trip",
		"match_type": "contains",
		"payee_id":   payee.ID,
	}
	toolOutput(t, b.h, "manage_rule", alias, &manageOut{})

	_, r := previewTool(t, b.h, "manage_rule", alias)

	b.h.ExpectToolError(r, "validation_failed", "pattern")
}
