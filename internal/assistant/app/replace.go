package app

import (
	"context"
	"errors"
	"maps"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/assistant/domain"
)

// replacement is the open proposal a call replaces and its waiting dependents, their refs re-pointed
// to the new proposal (spec 2026-12-04, PR2 and PR5). old.ID is uuid.Nil when the call replaces none.
type replacement struct {
	old        domain.Proposal
	dependents []domain.Proposal
}

// replacement checks the proposal that replaces names against p, the proposal that replaces it.
func (s *Service) replacement(
	ctx context.Context,
	booksID int64,
	p domain.Proposal,
	replaces string,
) (replacement, error) {
	if replaces == "" {
		return replacement{}, nil
	}

	stored, err := s.repo.Proposals(ctx, booksID, p.ConversationID)
	if err != nil {
		return replacement{}, err
	}

	id, err := uuid.Parse(replaces)
	index := slices.IndexFunc(stored, func(q domain.Proposal) bool { return q.ID == id })

	if err != nil || index < 0 {
		return replacement{}, replaceFailure(
			"must be the proposal_id of a proposal of this conversation",
		)
	}

	old := stored[index]
	if reason := unreplaceable(old, p, s.now()); reason != "" {
		return replacement{}, replaceFailure(reason)
	}

	return replacement{old: old, dependents: repointed(stored, old.ID, p.ID)}, nil
}

// insert stores p and closes the proposal it replaces: discarded when the running turn created it,
// so the answer never carries it, and replaced otherwise (PR4).
func (s *Service) insert(
	ctx context.Context,
	booksID int64,
	p domain.Proposal,
	r replacement,
) error {
	if r.old.ID == uuid.Nil {
		return s.repo.InsertProposal(ctx, booksID, p)
	}

	t, inTurn := ctx.Value(turnKey{}).(*turnState)
	inTurn = inTurn && t.has(r.old.ID)

	status := domain.ProposalReplaced
	if inTurn {
		status = domain.ProposalDiscarded
	}

	err := s.repo.ReplaceProposal(ctx, booksID, p, r.old.ID, status, r.dependents)
	if errors.Is(err, domain.ErrProposalDecided) {
		return replaceFailure("names a proposal the user already decided")
	}

	if err != nil {
		return err
	}

	if inTurn {
		t.remove(r.old.ID)
	}

	s.logProposal(ctx, booksID, r.old.ID, r.old.Tool, string(status))

	return nil
}

// unreplaceable returns why old cannot be replaced by p, or "" when it can.
func unreplaceable(old, p domain.Proposal, now time.Time) string {
	switch {
	case old.Tool != p.Tool:
		return "must name a proposal of the same tool; it names one of " + old.Tool
	case old.Undoes != uuid.Nil:
		return "must not name an undo"
	case old.Expired(now):
		return "names an expired proposal; propose again without replaces"
	case old.Status != domain.ProposalPending && old.Status != domain.ProposalWaiting:
		return "names a proposal already " + string(old.Status)
	case slices.Contains(p.WaitingFor(), old.ID):
		return "names a proposal that proposal.refs also names"
	}

	return ""
}

// repointed returns each waiting proposal of stored whose refs name from, with those refs naming to.
func repointed(stored []domain.Proposal, from, to uuid.UUID) []domain.Proposal {
	var out []domain.Proposal

	for _, q := range stored {
		if q.Status != domain.ProposalWaiting || !slices.Contains(q.WaitingFor(), from) {
			continue
		}

		refs := maps.Clone(q.Refs)
		for key, value := range refs {
			if id, pointer, _ := strings.Cut(value, "#"); id == from.String() {
				refs[key] = strings.TrimSuffix(to.String()+"#"+pointer, "#")
			}
		}

		q.Refs = refs
		out = append(out, q)
	}

	return out
}

func replaceFailure(message string) error {
	return argumentFailure("proposal.replaces", message)
}
