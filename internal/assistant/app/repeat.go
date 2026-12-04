package app

import (
	"context"
	"encoding/json"
	"fmt"
	"math/big"

	"github.com/andrelopes-code/equori/internal/assistant/domain"
)

// repeatFields are the argument pointers of record_transaction that identify a transaction for PR7.
var repeatFields = []string{"/from_account_id", "/date", "/amount"}

// checkRepeat refuses a record_transaction that repeats the account, date and amount of an open or
// executed proposal of the conversation, other than the one it replaces (spec 2026-12-04, PR7 to PR10).
func (s *Service) checkRepeat(
	ctx context.Context,
	booksID int64,
	p domain.Proposal,
	meta ProposalMeta,
) error {
	key, ok := repeatKey(p.Tool, p.Arguments, p.Refs)
	if !ok || meta.Distinct {
		return nil
	}

	stored, err := s.repo.Proposals(ctx, booksID, p.ConversationID)
	if err != nil {
		return err
	}

	now := s.now()

	for _, q := range stored {
		open := (q.Status == domain.ProposalPending || q.Status == domain.ProposalWaiting) &&
			!q.Expired(now)
		if (!open && q.Status != domain.ProposalExecuted) || q.ID.String() == meta.Replaces {
			continue
		}

		if other, ok := repeatKey(q.Tool, q.Arguments, q.Refs); ok && other == key {
			return replaceFailure(repeatMessage(q, open))
		}
	}

	return nil
}

// repeatKey returns from_account_id, date and the exact amount of a record_transaction, joined by
// "|"; false for another tool, for one of those fields mapped in refs, or for an amount that is not
// a decimal.
func repeatKey(tool string, args []byte, refs map[string]string) (string, bool) {
	if tool != "record_transaction" {
		return "", false
	}

	for _, field := range repeatFields {
		if _, mapped := refs[field]; mapped {
			return "", false
		}
	}

	var in struct {
		From   string `json:"from_account_id"`
		Date   string `json:"date"`
		Amount string `json:"amount"`
	}
	if json.Unmarshal(args, &in) != nil {
		return "", false
	}

	amount, ok := new(big.Rat).SetString(in.Amount)
	if !ok {
		return "", false
	}

	return in.From + "|" + in.Date + "|" + amount.RatString(), true
}

func repeatMessage(q domain.Proposal, open bool) string {
	message := fmt.Sprintf(
		"repeats proposal %s (%s) with the same from_account_id, date and amount; ",
		q.ID,
		q.Status,
	)
	if open {
		message += fmt.Sprintf("set proposal.replaces to %s to correct it, or ", q.ID)
	}

	return message + "set proposal.distinct true when this is a second transaction"
}
