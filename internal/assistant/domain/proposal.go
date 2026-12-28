package domain

import (
	"maps"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
)

type ProposalStatus string

const (
	ProposalPending   ProposalStatus = "pending"
	ProposalExecuting ProposalStatus = "executing"
	ProposalExecuted  ProposalStatus = "executed"
	ProposalFailed    ProposalStatus = "failed"
	ProposalRejected  ProposalStatus = "rejected"
	ProposalStale     ProposalStatus = "stale"
	ProposalDiscarded ProposalStatus = "discarded"
	ProposalWaiting   ProposalStatus = "waiting"
	ProposalBlocked   ProposalStatus = "blocked"
	ProposalReplaced  ProposalStatus = "replaced"
)

// Lifetimes of a proposal. One whose preview has a basis goes stale when the data it depends on
// changes, so it waits longer than one nothing invalidates (quality design 2026-12-28, AQ4).
const (
	ProposalTTL        = 15 * time.Minute
	GuardedProposalTTL = 24 * time.Hour
)

// Proposal is a write the assistant asks the user to confirm. MessageID is uuid.Nil until attached and
// DecidedAt is zero until decided.
type Proposal struct {
	ID, ConversationID, MessageID uuid.UUID
	Tool                          string
	Arguments, Preview, Result    []byte
	Basis                         string
	Status                        ProposalStatus
	Suggested                     bool
	Reason, Summary               string
	// Refs maps a JSON pointer of Arguments to "<proposal id>[#<pointer of its result>]" (spec 2026-11-03 §4.1).
	Refs                 map[string]string
	CreatedAt, ExpiresAt time.Time
	DecidedAt            time.Time
	// Undoes is the executed proposal whose inverse this one runs, and UndoneBy the executed undo
	// of this one (answer views design V19); uuid.Nil when none.
	Undoes, UndoneBy uuid.UUID
	// ReplacedBy is the proposal that corrected this one (spec 2026-12-04, PR4); uuid.Nil when none.
	ReplacedBy uuid.UUID
}

func (p Proposal) Expired(now time.Time) bool {
	return (p.Status == ProposalPending || p.Status == ProposalWaiting) && !now.Before(p.ExpiresAt)
}

// WaitingFor returns the proposal IDs of Refs, in the order of the sorted keys, without repeats.
func (p Proposal) WaitingFor() []uuid.UUID {
	var ids []uuid.UUID

	for _, key := range slices.Sorted(maps.Keys(p.Refs)) {
		raw, _, _ := strings.Cut(p.Refs[key], "#")

		id, err := uuid.Parse(raw)
		if err != nil || slices.Contains(ids, id) {
			continue
		}

		ids = append(ids, id)
	}

	return ids
}
