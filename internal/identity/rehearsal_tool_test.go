package identity_test

import (
	"encoding/json"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/platform/auth"
)

// ADR 041: the preview of manage_book meets the refusal of its call: the only owner leaves the
// owner role or the book.
func TestPreviewMeetsTheRefusalsOfTheCall(t *testing.T) {
	t.Parallel()
	h := apitest.New(t)
	ownerID := h.MemberIDOf("owner@example.com")

	for _, args := range []map[string]any{
		{"action": "change_member_role", "member_id": ownerID, "role": "write"},
		{"action": "remove_member", "member_id": ownerID},
	} {
		b, err := json.Marshal(args)
		if err != nil {
			t.Fatal(err)
		}

		_, r, err := h.App.Tools.Preview(
			h.WithIdentity("owner@example.com", auth.RoleOwner),
			"manage_book",
			b,
		)
		if err != nil {
			t.Fatal(err)
		}

		h.ExpectToolError(r, "last_owner", "")
	}
}
