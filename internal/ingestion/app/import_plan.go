package app

import (
	"context"
	"slices"
	"time"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ingestion/domain"
	"github.com/andrelopes-code/equori/internal/platform/money"
)

// importPlan is the state of one importRecords call: the lines, their claimed records and the
// groups the lines fall into.
type importPlan struct {
	batch    *domain.Batch
	currency money.Currency
	sync     bool
	// opensOn is the opening date of the account of a file import (A263).
	opensOn time.Time
	lines   []domain.NormalizedRecord
	reserve func(domain.NormalizedRecord) domain.ReserveOutcome
	// source is what decides the yield lines; nil for an account without reserves (A264).
	source  *yieldSource
	claimed []Claim
	// first marks the lines the source reports for the first time, before a withdrawn record
	// is reopened (A261).
	first []bool
	// closedBefore is the date of the account's last reconciled balance in a sync (A261).
	closedBefore *time.Time

	pending []*domain.ExternalRecord
	updated []domain.ExternalRecord
	creates []NewLine
	created []*domain.ExternalRecord
	matches []Match
	matched []*domain.ExternalRecord
	scoring []scoredLine
	parts   []InstallmentLine
	retried []*domain.ExternalRecord
	again   []InstallmentLine
	yields  []yieldLine
	// at holds the source timestamp of each new line by record (A268 RL2).
	at       map[uuid.UUID]time.Time
	releases []releaseLine
	pairs    []releasePair
	// notes holds the other trades of each note candidate by its transaction (A273 NM4);
	// postings are the candidates of the batch's lines.
	notes    map[uuid.UUID][]uuid.UUID
	postings []domain.LedgerPosting
}

// importRecords deduplicates, matches and creates the lines of one batch with a constant
// number of ledger commits, so that a 1,000-line file stays within N07. A record that a
// previous import left received is processed again (P4 amendment A12). In a sync, a stored
// line the aggregator changed is updated (P6 A36), a withdrawn line returned again is
// processed again (A38), and a line the ledger refuses waits for review instead of failing
// the batch. reserve, when set, resolves the reserved balance a new line moves money to (A212),
// and source decides the yield lines (A264).
func (s *Service) importRecords(
	ctx context.Context,
	batch *domain.Batch,
	currency money.Currency,
	opensOn time.Time,
	lines []domain.NormalizedRecord,
	reserve func(domain.NormalizedRecord) domain.ReserveOutcome,
	source *yieldSource,
) error {
	p := &importPlan{
		batch:    batch,
		currency: currency,
		sync:     batch.Source == domain.SourceAggregator,
		opensOn:  opensOn,
		lines:    lines,
		reserve:  reserve,
		source:   source,
		at:       map[uuid.UUID]time.Time{},
	}

	if err := s.claimLines(ctx, p); err != nil {
		return err
	}

	postings, err := s.unlinked(ctx, batch, p.claimed)
	if err != nil {
		return err
	}

	p.notes, p.postings = notesOf(postings), postings

	if err := s.classifyLines(ctx, p); err != nil {
		return err
	}

	assigned, err := s.assign(ctx, batch.BooksID, p.scoring, postings)
	if err != nil {
		return err
	}

	repeated, err := s.repeatedLines(ctx, p, assigned)
	if err != nil {
		return err
	}

	grouped, err := s.groupedLines(ctx, p, assigned, repeated, postings)
	if err != nil {
		return err
	}

	held, err := s.heldBackLines(ctx, p, assigned, repeated, grouped)
	if err != nil {
		return err
	}

	p.route(assigned, repeated, grouped, held)

	return s.applyPlan(ctx, p)
}

func (s *Service) applyPlan(ctx context.Context, p *importPlan) error {
	if err := s.linkMatches(ctx, p); err != nil {
		return err
	}

	if err := s.pairLines(ctx, p); err != nil {
		return err
	}

	p.takePairs()

	if err := s.create(
		ctx,
		p.batch.BooksID,
		p.sync,
		p.opensOn,
		p.creates,
		p.created,
	); err != nil {
		return err
	}

	if err := s.placeInstallments(ctx, p); err != nil {
		return err
	}

	if err := s.settleReleases(ctx, p); err != nil {
		return err
	}

	if err := s.settleYields(ctx, p); err != nil {
		return err
	}

	return s.saveOutcomes(ctx, p)
}

func (p *importPlan) offerAgain(rec *domain.ExternalRecord, r domain.NormalizedRecord) {
	// A90: an installment line waiting for review is offered again; what refused it
	// (a reconciled installment, a line of an earlier rule) may have changed.
	withFacts(rec, r)

	line := p.lineOf(rec, r)
	p.retried, p.again = append(
		p.retried,
		rec,
	), append(
		p.again,
		InstallmentLine{RecordID: rec.ID, Line: line, Installment: *r.Installment},
	)
}

func (p *importPlan) route(
	assigned []domain.Assignment,
	repeated map[int]bool,
	grouped map[int]uuid.UUID,
	held map[int]bool,
) {
	p.postings = untaken(p.postings, assigned)

	for i, a := range assigned {
		rec := p.scoring[i].rec
		if repeated[i] {
			// A142: the source reports a recorded payment under a second id.
			rec.State, rec.ReviewReason = domain.StateNeedsReview, domain.ReviewRepeated
			continue
		}

		if entry, ok := grouped[i]; ok {
			// A168: the lines of a group wait for the owner with the entry as their candidate.
			rec.State, rec.ReviewReason, rec.Candidates = domain.StateNeedsReview, domain.ReviewGroup, []uuid.UUID{
				entry,
			}

			continue
		}

		if held[i] {
			// A215: the stored line did not return, so this one may be it under another name or id.
			rec.State, rec.ReviewReason = domain.StateNeedsReview, domain.ReviewDuplicate
			continue
		}

		p.routeZone(i, a)
	}
}

func (p *importPlan) routeZone(i int, a domain.Assignment) {
	rec, line := p.scoring[i].rec, p.scoring[i].line

	switch {
	case a.Zone == domain.ZoneNew && p.scoring[i].reserveReview:
		// A213: a line no reserve resolves books nothing a balance could turn into yield.
		rec.State, rec.ReviewReason = domain.StateNeedsReview, domain.ReviewReserve
	case a.Zone == domain.ZoneNew && p.scoring[i].yield:
		p.yields = append(p.yields, yieldLine{rec: rec, line: line, closed: p.scoring[i].closed})
	case a.Zone == domain.ZoneNew && p.scoring[i].closed:
		// A261: a reconciled balance the bank reported after the line's date left it out.
		rec.State, rec.ReviewReason = domain.StateNeedsReview, domain.ReviewReconciled
	case a.Zone == domain.ZoneNew && p.scoring[i].release:
		p.releases = append(p.releases, releaseLine{rec: rec, withdrawal: -1})
	case a.Zone == domain.ZoneNew && p.awaitsTrades(rec):
	case a.Zone == domain.ZoneNew:
		p.creates, p.created = append(
			p.creates,
			NewLine{RecordID: rec.ID, Line: line},
		), append(
			p.created,
			rec,
		)
	case a.Zone == domain.ZoneLink:
		p.matches = append(
			p.matches,
			Match{
				RecordID:      rec.ID,
				TransactionID: a.TransactionID,
				AccountID:     rec.AccountID,
				Pending:       line.Pending,
				Others:        p.notes[a.TransactionID],
			},
		)
		p.matched = append(p.matched, rec)
	default:
		rec.State, rec.ReviewReason, rec.Scores = domain.StateNeedsReview, string(
			a.Zone,
		), a.Candidates

		rec.Candidates = make([]uuid.UUID, len(a.Candidates))
		for j, c := range a.Candidates {
			rec.Candidates[j] = c.TransactionID
		}
	}
}

func (p *importPlan) lineOf(rec *domain.ExternalRecord, r domain.NormalizedRecord) Line {
	return Line{
		AccountID:   rec.AccountID,
		Currency:    p.currency,
		Date:        rec.Date,
		Amount:      rec.Amount,
		Description: truncate(rec.Description),
		Pending:     r.Pending,
		DueDate:     r.DueDate,
		Category:    r.Category,
		Kind:        r.Kind,
	}
}

func (p *importPlan) scored(i int, line Line, reserveReview bool) scoredLine {
	r := p.lines[i]

	return scoredLine{
		rec:           &p.claimed[i].Record,
		line:          line,
		reserveReview: reserveReview,
		closed:        p.closed(i, r),
		yield:         p.source != nil && r.Yield,
		release:       p.source != nil && r.ReserveRelease,
	}
}

// closed reports a first-reported line dated before the last reconciled balance (A261).
func (p *importPlan) closed(i int, r domain.NormalizedRecord) bool {
	return p.first[i] && p.closedBefore != nil && r.Date.Before(*p.closedBefore)
}

// reopenWithdrawn turns a withdrawn record that the aggregator returned into a received one.
func reopenWithdrawn(claimed []Claim, lines []domain.NormalizedRecord) {
	for i := range claimed {
		if rec := &claimed[i].Record; claimed[i].Existed && rec.State == domain.StateWithdrawn {
			withFacts(rec, lines[i])
			rec.Date, rec.Amount, rec.State, rec.TransactionID, rec.Candidates = lines[i].Date, lines[i].Amount, domain.StateReceived, uuid.Nil, nil
			rec.ReviewReason, rec.Scores = "", nil
			rec.Decision, rec.Undo = "", domain.Undo{}
			claimed[i].Existed = false
		}
	}
}

// notesOf maps each note candidate to the other trades its line confirms (A273 NM4).
func notesOf(postings []domain.LedgerPosting) map[uuid.UUID][]uuid.UUID {
	out := map[uuid.UUID][]uuid.UUID{}
	for _, p := range postings {
		if len(p.Others) > 0 {
			out[p.TransactionID] = p.Others
		}
	}

	return out
}

// awaitsTrades sends to review a line with nothing to link that may pay trades no record
// confirms, with those trades as its candidates (A273 NM8).
func (p *importPlan) awaitsTrades(rec *domain.ExternalRecord) bool {
	near := domain.NearTrades(domain.MatchLine{Date: rec.Date, Amount: rec.Amount}, p.postings)
	if len(near) == 0 {
		return false
	}

	rec.State, rec.ReviewReason, rec.Candidates = domain.StateNeedsReview,
		domain.ReviewUnlinkedTrades, near

	return true
}

// untaken leaves out of postings the transactions a line of the batch links, so they send no
// other line of the batch to review (A273 NM8).
func untaken(postings []domain.LedgerPosting, assigned []domain.Assignment) []domain.LedgerPosting {
	taken := map[uuid.UUID]bool{}
	for _, a := range assigned {
		if a.Zone == domain.ZoneLink {
			taken[a.TransactionID] = true
		}
	}

	return slices.DeleteFunc(slices.Clone(postings), func(p domain.LedgerPosting) bool {
		return taken[p.TransactionID]
	})
}
