package postgres

import (
	"errors"
	"testing"

	"github.com/andrelopes-code/equori/internal/identity/app"
	"github.com/andrelopes-code/equori/internal/identity/domain"
	"github.com/andrelopes-code/equori/internal/platform/postgres/pgtest"
)

// TestReplacePasswordComparesHash covers HA59: a change verified against a hash that another change
// replaced is refused.
func TestReplacePasswordComparesHash(t *testing.T) {
	t.Parallel()

	ctx := t.Context()
	repo := NewRepository(pgtest.New(t))

	m, _, err := repo.CreateMember(
		ctx,
		domain.Member{
			Email:        "ann@example.com",
			PasswordHash: "first",
			Role:         domain.RoleMember,
			Language:     "pt",
		},
		"BR",
		"BRL",
	)
	if err != nil {
		t.Fatal(err)
	}

	err = repo.ReplacePassword(
		ctx,
		app.PasswordChange{MemberID: m.ID, Hash: "second", Replaces: "first"},
	)
	if err != nil {
		t.Fatal(err)
	}

	err = repo.ReplacePassword(
		ctx,
		app.PasswordChange{MemberID: m.ID, Hash: "third", Replaces: "first"},
	)
	if !errors.Is(err, app.ErrPasswordInvalid) {
		t.Fatalf("stale change err = %v, want ErrPasswordInvalid", err)
	}

	got, err := repo.MemberByID(ctx, m.ID)
	if err != nil {
		t.Fatal(err)
	}

	if got.PasswordHash != "second" {
		t.Fatalf("hash = %q, want %q", got.PasswordHash, "second")
	}

	err = repo.ReplacePassword(ctx, app.PasswordChange{MemberID: m.ID, Hash: "fourth"})
	if err != nil {
		t.Fatal(err)
	}

	if err := repo.ReplacePassword(
		ctx,
		app.PasswordChange{MemberID: m.ID + 1000, Hash: "x"},
	); !errors.Is(err, app.ErrNotFound) {
		t.Fatalf("unknown member err = %v, want ErrNotFound", err)
	}
}
