package assistant_test

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/platform/llm/llmtest"
)

// AQ4: the basis of a proposal guards it, so it stays confirmable for 24 hours; a proposal without
// a basis, which no change of the book makes stale, keeps 15 minutes.
func TestProposalLifetime(t *testing.T) {
	t.Parallel()

	for _, tt := range []struct {
		name, basis string
		after       time.Duration
		want        int
	}{
		{"guarded_after_hours", "v1", 23 * time.Hour, http.StatusOK},
		{"guarded_after_a_day", "v1", 24 * time.Hour, http.StatusConflict},
		{"unguarded_in_time", "", 14 * time.Minute, http.StatusOK},
		{"unguarded_late", "", 15 * time.Minute, http.StatusConflict},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			e := newProposalEnv(t)
			e.note.basis.Store(tt.basis)

			id := e.propose(t, e.h.OwnerID(), "x")
			later := e.now.Load().Add(tt.after)
			e.now.Store(&later)

			if r := e.post(id, "confirm"); r.Status != tt.want {
				t.Errorf("status = %d, want %d: %s", r.Status, tt.want, r.Body)
			}
		})
	}
}

// AQ4: a dependent proposal waits as long as the proposal it depends on.
func TestWaitingProposalLivesAsLongAsItsParent(t *testing.T) {
	t.Parallel()
	e := newProposalEnv(t)
	conv := e.conversation(t)
	parent := e.make(t, conv, nil)
	child := e.make(t, conv, ref(parent))

	later := e.now.Load().Add(5 * time.Hour)
	e.now.Store(&later)
	e.confirmOK(t, parent.ID)

	e.expectStatus(t, child.ID, "pending")
	e.confirmOK(t, child.ID)
}

// AQ5: the lines the history adds to an earlier answer never reach the member as text.
func TestTurnDropsHistoryLines(t *testing.T) {
	t.Parallel()

	p := llmtest.New("aistudio", textStep("Corrigi o nome.\n\n"+
		"[proposal a882737d-7f3a-4b5e-9a66-0641fd19914a change_transaction: waiting]\n"+
		"[view txs \"Uber\": Data, Valor]"))
	h := turnHarness(t, p)

	if got := lastAnswer(t, h, "É Pão de Minas"); got.Content != "Corrigi o nome." {
		t.Errorf("content = %q", got.Content)
	}
}

// AQ8: the turn starts with the uncategorized transactions, the subject members open with most.
func TestTurnStartsWithUncategorizedTransactions(t *testing.T) {
	t.Parallel()

	p := llmtest.New("aistudio", textStep("ok"))
	h := turnHarness(t, p)

	lastAnswer(t, h, "Oi")

	system := p.Requests()[0].Request.System
	if want := "\nsearch_transactions uncategorized: {"; !strings.Contains(system, want) {
		t.Errorf("system lacks %q", want)
	}
}

func lastAnswer(t *testing.T, h *apitest.Harness, text string) turnAnswer {
	t.Helper()

	events := parseSSE(sendTurn(h, h.Client, map[string]any{"text": text}).Body)
	last := events[len(events)-1]

	if last.Name != "answer" {
		t.Fatalf("last event = %+v", last)
	}

	var answer turnAnswer
	if err := json.Unmarshal([]byte(last.Data), &answer); err != nil {
		t.Fatal(err)
	}

	return answer
}
