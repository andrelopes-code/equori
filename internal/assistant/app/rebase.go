package app

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/andrelopes-code/equori/internal/assistant/domain"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// freshSiblings returns the other pending proposals of p's conversation whose preview still matches
// their basis, read before p executes.
func (s *Service) freshSiblings(
	ctx context.Context,
	booksID int64,
	p domain.Proposal,
	now time.Time,
) ([]domain.Proposal, error) {
	stored, err := s.repo.Proposals(ctx, booksID, p.ConversationID)
	if err != nil {
		return nil, err
	}

	var fresh []domain.Proposal

	for _, q := range stored {
		if q.ID == p.ID || q.Status != domain.ProposalPending || q.Expired(now) {
			continue
		}

		pv, res, err := s.tools.Preview(ctx, q.Tool, q.Arguments)
		if err != nil {
			return nil, err
		}

		if !res.IsError && tool.PreviewDigest(pv) == q.Basis {
			fresh = append(fresh, q)
		}
	}

	return fresh, nil
}

// rebase stores the current preview of each proposal of fresh, so a change made only by the
// executed sibling does not make it stale (spec 2026-10-23-assistant-chat-design §8.2).
func (s *Service) rebase(ctx context.Context, booksID int64, fresh []domain.Proposal) error {
	for _, q := range fresh {
		pv, res, err := s.tools.Preview(ctx, q.Tool, q.Arguments)
		if err != nil {
			return err
		}

		basis := tool.PreviewDigest(pv)
		if res.IsError || basis == q.Basis {
			continue
		}

		preview, err := json.Marshal(pv)
		if err != nil {
			return fmt.Errorf("encode preview of %s: %w", q.Tool, err)
		}

		rebased := domain.Proposal{ID: q.ID, Preview: preview, Basis: basis}
		if err := s.repo.RebaseProposal(ctx, booksID, rebased, q.Basis); err != nil {
			return err
		}

		s.logProposal(ctx, booksID, q.ID, q.Tool, "rebased")
	}

	return nil
}
