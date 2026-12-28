package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/assistant/domain"
	"github.com/andrelopes-code/equori/internal/platform/auth"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

var (
	ErrProposalExpired = errors.New("the proposal expired")
	ErrProposalClosed  = errors.New("the proposal was already decided")
	ErrProposalStale   = errors.New("the data changed after the proposal")
	ErrProposalWaiting = errors.New("the proposal waits for another proposal")
)

// ToolFailure is a tool error the model receives as the result of its call.
type ToolFailure struct{ Content []byte }

func (e *ToolFailure) Error() string { return "tool failed" }

// UseTools sets the tool set proposals preview and execute; the chat does not run without it.
func (s *Service) UseTools(t Tools) { s.tools = t }

func (s *Service) logProposal(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
	name, decision string,
) {
	s.log.InfoContext(
		ctx,
		"assistant proposal",
		"books_id",
		booksID,
		"proposal_id",
		id,
		"tool",
		name,
		"decision",
		decision,
	)
}

// ProposalMeta is the chat metadata of a write call (spec 2026-11-03 §4.1).
type ProposalMeta struct {
	Suggested bool              `json:"suggested,omitzero"`
	Reason    string            `json:"reason,omitzero"`
	Refs      map[string]string `json:"refs,omitzero"`
	Summary   string            `json:"summary,omitzero"`
	// Replaces is the proposal_id of the open proposal this one corrects (spec 2026-12-04, PR1).
	Replaces string `json:"replaces,omitzero"`
	// Distinct marks a second transaction equal to another proposal (spec 2026-12-04, PR10).
	Distinct bool `json:"distinct,omitzero"`
}

// Propose stores a proposal of a write tool and returns what the model receives: a pending proposal
// with its preview, or a waiting one when it refers to proposals that are not executed yet.
func (s *Service) Propose(
	ctx context.Context,
	booksID int64,
	conversationID uuid.UUID,
	name string,
	args json.RawMessage,
	meta ProposalMeta,
) (json.RawMessage, error) {
	if err := validateMeta(meta); err != nil {
		return nil, err
	}

	p := domain.Proposal{
		ID:             uuid.New(),
		ConversationID: conversationID,
		Tool:           name,
		Arguments:      args,
		Status:         domain.ProposalPending,
		Suggested:      meta.Suggested,
		Reason:         strings.TrimSpace(meta.Reason),
		Summary:        strings.TrimSpace(meta.Summary),
		Refs:           meta.Refs,
	}

	replaced, err := s.replacement(ctx, booksID, p, meta.Replaces)
	if err != nil {
		return nil, err
	}

	if err := s.prepare(ctx, booksID, &p); err != nil {
		return nil, err
	}

	if err := s.checkRepeat(ctx, booksID, p, meta); err != nil {
		return nil, err
	}

	p.CreatedAt = s.now()

	if err := s.insert(ctx, booksID, p, replaced); err != nil {
		return nil, err
	}

	s.logProposal(ctx, booksID, p.ID, name, "created")

	if t, ok := ctx.Value(turnKey{}).(*turnState); ok {
		t.add(p.ID)
	}

	return s.proposalResult(ctx, booksID, p)
}

// prepare resolves the refs of p, runs its preview and sets its expiry: the real preview, or the
// one without changes while p waits for its parents. A waiting proposal lives as long as they do.
func (s *Service) prepare(ctx context.Context, booksID int64, p *domain.Proposal) error {
	p.ExpiresAt = s.now().Add(domain.ProposalTTL)

	if len(p.Refs) > 0 {
		parents, err := s.refParents(ctx, booksID, p.ConversationID, p.Arguments, p.Refs)
		if err != nil {
			return err
		}

		if err := s.resolveProposal(p, parents); err != nil {
			return err
		}

		for _, parent := range parents {
			if parent.ExpiresAt.After(p.ExpiresAt) {
				p.ExpiresAt = parent.ExpiresAt
			}
		}
	}

	if p.Status == domain.ProposalPending {
		return s.preview(ctx, booksID, p)
	}

	return s.previewWaiting(p)
}

// resolveProposal sets the arguments of p from its executed parents, or marks p waiting after it
// validated the arguments against the schema of the tool.
func (s *Service) resolveProposal(p *domain.Proposal, parents map[uuid.UUID]domain.Proposal) error {
	results := map[uuid.UUID][]byte{}

	for id, parent := range parents {
		if parent.Status != domain.ProposalExecuted {
			res, err := s.tools.Validate(p.Tool, p.Arguments)
			if err != nil {
				return err
			}

			if res.IsError {
				return &ToolFailure{Content: res.Content}
			}

			p.Status = domain.ProposalWaiting

			return nil
		}

		results[id] = parent.Result
	}

	args, missing, err := resolveRefs(p.Arguments, p.Refs, results)
	if err != nil {
		return err
	}

	if missing != "" {
		return argumentFailure(
			"proposal.refs",
			fmt.Sprintf(
				"%s: the referenced result has no value at %s",
				missing,
				resultPointer(p.Refs[missing]),
			),
		)
	}

	p.Arguments = args

	return nil
}

// preview runs the preview of p and stores it with its basis and its expiry.
func (s *Service) preview(ctx context.Context, booksID int64, p *domain.Proposal) error {
	pv, res, err := s.tools.Preview(auth.WithBooksID(ctx, booksID), p.Tool, p.Arguments)
	if err != nil {
		return err
	}

	if res.IsError {
		return &ToolFailure{Content: res.Content}
	}

	if p.Preview, err = json.Marshal(pv); err != nil {
		return fmt.Errorf("encode preview of %s: %w", p.Tool, err)
	}

	p.Basis = tool.PreviewDigest(pv)
	p.ExpiresAt = s.now().Add(lifetime(pv))

	return nil
}

func lifetime(pv tool.Preview) time.Duration {
	if pv.Basis == "" {
		return domain.ProposalTTL
	}

	return domain.GuardedProposalTTL
}

// kindNamesAction lists the tools whose preview action carries the kind argument, as
// their toolapi builds it; in other tools kind is a field of the record.
var kindNamesAction = map[string]bool{"record_investment": true, "record_corporate_action": true}

// previewWaiting gives a waiting proposal the preview without changes; the real preview runs at promotion.
func (s *Service) previewWaiting(p *domain.Proposal) error {
	action := p.Tool

	var in struct {
		Action string `json:"action"`
		Kind   string `json:"kind"`
	}
	if json.Unmarshal(p.Arguments, &in) == nil {
		switch {
		case in.Action != "":
			action += "." + in.Action
		case kindNamesAction[p.Tool] && in.Kind != "":
			action += "." + in.Kind
		}
	}

	var err error

	p.Preview, err = json.Marshal(tool.Preview{Action: action, Changes: []tool.Change{}})

	return err
}

// unclaimed explains why a proposal could not be claimed or rejected.
func (s *Service) unclaimed(ctx context.Context, booksID, memberID int64, id uuid.UUID) error {
	p, err := s.repo.Proposal(ctx, booksID, memberID, id)
	if err != nil {
		return err
	}

	if p.Expired(s.now()) {
		s.logProposal(ctx, booksID, id, p.Tool, "expired")
		return ErrProposalExpired
	}

	if p.Status == domain.ProposalWaiting {
		return ErrProposalWaiting
	}

	return ErrProposalClosed
}

// Confirm executes a pending proposal at most once (spec 8.2).
func (s *Service) Confirm(
	ctx context.Context,
	booksID, memberID int64,
	id uuid.UUID,
) (domain.Proposal, error) {
	now := s.now()

	p, ok, err := s.repo.ClaimProposal(ctx, booksID, memberID, id, now)
	if err != nil {
		return domain.Proposal{}, err
	}

	if !ok {
		return domain.Proposal{}, s.unclaimed(ctx, booksID, memberID, id)
	}

	ctx = auth.WithBooksID(ctx, booksID)

	if err := s.checkBasis(ctx, booksID, id, p, now); err != nil {
		return domain.Proposal{}, err
	}

	fresh, err := s.freshSiblings(ctx, booksID, p, now)
	if err != nil {
		return domain.Proposal{}, err
	}

	res, err := s.tools.Call(ctx, p.Tool, p.Arguments)
	if err != nil {
		return domain.Proposal{}, err
	}

	status, decision := domain.ProposalExecuted, "executed"
	if res.IsError {
		status, decision = domain.ProposalFailed, "failed"
	}

	if err := s.repo.DecideProposal(ctx, booksID, id, status, res.Content, now); err != nil {
		return domain.Proposal{}, err
	}

	s.logProposal(ctx, booksID, id, p.Tool, decision)
	p.Status, p.Result, p.DecidedAt = status, res.Content, now

	if status == domain.ProposalExecuted {
		if err := s.rebase(ctx, booksID, fresh); err != nil {
			return p, err
		}

		return p, s.promote(ctx, booksID, p.ConversationID)
	}

	return p, s.block(ctx, booksID, p.ConversationID, id)
}

// checkBasis marks p stale and blocks its conversation when the preview no longer matches the basis.
func (s *Service) checkBasis(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
	p domain.Proposal,
	now time.Time,
) error {
	pv, res, err := s.tools.Preview(ctx, p.Tool, p.Arguments)
	if err != nil {
		return err
	}

	if res.IsError || tool.PreviewDigest(pv) != p.Basis {
		if err := s.repo.DecideProposal(
			ctx,
			booksID,
			id,
			domain.ProposalStale,
			nil,
			now,
		); err != nil {
			return err
		}

		s.logProposal(ctx, booksID, id, p.Tool, "stale")

		if err := s.block(ctx, booksID, p.ConversationID, id); err != nil {
			return err
		}

		return ErrProposalStale
	}

	return nil
}

// Reject closes a pending proposal without executing it.
func (s *Service) Reject(
	ctx context.Context,
	booksID, memberID int64,
	id uuid.UUID,
) (domain.Proposal, error) {
	ok, err := s.repo.RejectProposal(ctx, booksID, memberID, id, s.now())
	if err != nil {
		return domain.Proposal{}, err
	}

	if !ok {
		return domain.Proposal{}, s.unclaimed(ctx, booksID, memberID, id)
	}

	p, err := s.repo.Proposal(ctx, booksID, memberID, id)
	if err != nil {
		return domain.Proposal{}, err
	}

	s.logProposal(ctx, booksID, id, p.Tool, "rejected")

	return p, s.block(ctx, booksID, p.ConversationID, id)
}
