package postgres_test

import (
	"errors"
	"reflect"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/assistant/domain"
	"github.com/andrelopes-code/equori/internal/assistant/postgres"
	"github.com/andrelopes-code/equori/internal/platform/postgres/pgtest"
)

// Spec 2026-12-04 PR3 to PR5: one transaction stores the new proposal, closes the replaced one and
// re-points its waiting dependents.
func TestReplaceProposal(t *testing.T) {
	t.Parallel()
	pool := pgtest.New(t)
	repo := postgres.NewRepository(pool)
	ctx := t.Context()
	ma, a := pgtest.CreateMember(t, pool)
	c := conversation(t, repo, a, ma, t0)

	old := newProposal(t, repo, a, c.ID)
	child := domain.Proposal{
		ID:             uuid.New(),
		ConversationID: c.ID,
		Tool:           "create_transaction",
		Arguments:      []byte(`{"a":"0"}`),
		Preview:        []byte(`{}`),
		Status:         domain.ProposalWaiting,
		Summary:        "s",
		Refs:           map[string]string{"/a": old.ID.String() + "#/id"},
		CreatedAt:      t0,
		ExpiresAt:      t0.Add(domain.ProposalTTL),
	}

	if err := repo.InsertProposal(ctx, a, child); err != nil {
		t.Fatal(err)
	}

	next := replacementOf(old, t0.Add(time.Minute))
	moved := child
	moved.Refs = map[string]string{"/a": next.ID.String() + "#/id"}

	err := repo.ReplaceProposal(
		ctx,
		a,
		next,
		old.ID,
		domain.ProposalReplaced,
		[]domain.Proposal{moved},
	)
	if err != nil {
		t.Fatal(err)
	}

	got, _ := repo.Proposal(ctx, a, ma, old.ID)
	if got.Status != domain.ProposalReplaced || got.ReplacedBy != next.ID ||
		!got.DecidedAt.Equal(next.CreatedAt) {
		t.Fatalf("replaced = %+v", got)
	}

	if got, err := repo.Proposal(ctx, a, ma, next.ID); err != nil ||
		got.Status != domain.ProposalPending {
		t.Fatalf("new = %+v, %v", got, err)
	}

	if got, _ := repo.Proposal(ctx, a, ma, child.ID); !reflect.DeepEqual(got.Refs, moved.Refs) {
		t.Fatalf("child refs = %v, want %v", got.Refs, moved.Refs)
	}

	// The replaced proposal is no longer open: a second replacement stores nothing.
	late := replacementOf(old, t0.Add(2*time.Minute))

	err = repo.ReplaceProposal(ctx, a, late, old.ID, domain.ProposalReplaced, nil)
	if !errors.Is(err, domain.ErrProposalDecided) {
		t.Fatalf("err = %v, want ErrProposalDecided", err)
	}

	if _, err := repo.Proposal(ctx, a, ma, late.ID); !errors.Is(err, domain.ErrProposalNotFound) {
		t.Fatalf("late proposal stored: %v", err)
	}
}

func replacementOf(old domain.Proposal, at time.Time) domain.Proposal {
	next := old
	next.ID = uuid.New()
	next.CreatedAt = at
	next.ExpiresAt = at.Add(domain.ProposalTTL)

	return next
}
