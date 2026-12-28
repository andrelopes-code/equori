package assistant_test

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/assistant"
	"github.com/andrelopes-code/equori/internal/assistant/app"
	"github.com/andrelopes-code/equori/internal/assistant/domain"
	"github.com/andrelopes-code/equori/internal/platform/llm"
	"github.com/andrelopes-code/equori/internal/platform/llm/llmtest"
)

// S802: a proposal replaced in the turn that created it is discarded and never reaches the answer.
func TestReplaceInTurn(t *testing.T) {
	t.Parallel()

	replace := llmtest.Step{Model: chatModel, Reply: func(req llm.Request) llm.Response {
		args := fmt.Sprintf(`{"id_ref":"y","proposal":{"replaces":%q}}`, lastProposalID(req))

		return callStep("make_for_test", args).Response
	}}
	p := llmtest.New(
		"aistudio",
		callStep("make_for_test", `{"id_ref":"x"}`),
		replace,
		textStep("ok"),
	)
	e := newProposalEnv(t, apitest.LLM(p))
	conv := e.conversation(t)

	r := sendTurn(e.h, e.h.Client, map[string]any{"text": "go", "conversation_id": conv.String()})

	events := parseSSE(r.Body)
	if r.Status != http.StatusOK || events[len(events)-1].Name != "answer" {
		t.Fatalf("turn = %d: %s", r.Status, r.Body)
	}

	var answer turnAnswer
	if err := json.Unmarshal([]byte(events[len(events)-1].Data), &answer); err != nil {
		t.Fatal(err)
	}

	if len(answer.Proposals) != 1 || answer.Proposals[0].Status != "pending" {
		t.Fatalf("answer proposals = %+v", answer.Proposals)
	}

	if got := e.rows(t, conv); got != "[discarded/detached pending/attached]" {
		t.Fatalf("rows = %s", got)
	}
}

// S803: a proposal of an earlier turn is replaced, names its successor and can no longer be confirmed.
func TestReplaceAcrossTurns(t *testing.T) {
	t.Parallel()
	e := newProposalEnv(t)
	conv := e.conversation(t)
	old := e.make(t, conv, nil)

	next, err := e.tryMake(t, conv, `{"id_ref":"y"}`, app.ProposalMeta{Replaces: old.ID})
	if err != nil {
		t.Fatal(err)
	}

	if next.Status != "awaiting_confirmation" {
		t.Fatalf("next = %+v", next)
	}

	e.expectStatus(t, old.ID, "replaced")

	var by string
	if err := e.h.Pool.QueryRow(
		t.Context(),
		`SELECT replaced_by::text FROM assistant_proposal WHERE id = $1`,
		old.ID,
	).Scan(&by); err != nil || by != next.ID {
		t.Fatalf("replaced_by = %q, %v; want %s", by, err, next.ID)
	}

	e.h.ExpectProblem(e.post(old.ID, "confirm"), http.StatusConflict, "proposal_closed", "")
}

// Spec 2026-12-04 PR2: a replacement names an open, unexpired proposal of the same tool and
// conversation; any other stores nothing.
func TestReplaceRefused(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name  string
		old   func(t *testing.T, e proposalEnv, conv uuid.UUID) string
		label string
	}{
		{
			name: "another conversation",
			old: func(t *testing.T, e proposalEnv, _ uuid.UUID) string {
				return e.make(t, e.conversation(t), nil).ID
			},
			label: "of this conversation",
		},
		{
			name:  "unknown",
			old:   func(*testing.T, proposalEnv, uuid.UUID) string { return uuid.NewString() },
			label: "of this conversation",
		},
		{
			name:  "another tool",
			old:   func(t *testing.T, e proposalEnv, conv uuid.UUID) string { return e.proposeNote(t, conv) },
			label: "note_for_test",
		},
		{
			name: "executed",
			old: func(t *testing.T, e proposalEnv, conv uuid.UUID) string {
				id := e.make(t, conv, nil).ID
				e.confirmOK(t, id)

				return id
			},
			label: "executed",
		},
		{
			name: "expired",
			old: func(t *testing.T, e proposalEnv, conv uuid.UUID) string {
				id := e.make(t, conv, nil).ID
				later := e.now.Load().Add(domain.GuardedProposalTTL)
				e.now.Store(&later)

				return id
			},
			label: "expired",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			e := newProposalEnv(t)
			conv := e.conversation(t)
			old := tt.old(t, e, conv)
			before := e.count(t)

			_, err := e.tryMake(t, conv, `{"id_ref":"y"}`, app.ProposalMeta{Replaces: old})

			tf, ok := errors.AsType[*app.ToolFailure](err)
			if !ok || !strings.Contains(string(tf.Content), "proposal.replaces") ||
				!strings.Contains(string(tf.Content), tt.label) {
				t.Fatalf("err = %v", err)
			}

			if got := e.count(t); got != before {
				t.Fatalf("proposals = %d, want %d", got, before)
			}
		})
	}
}

// Spec 2026-12-04 PR5: a waiting dependent of the replaced proposal waits for its successor.
func TestReplaceRepointsDependents(t *testing.T) {
	t.Parallel()
	e := newProposalEnv(t)
	conv := e.conversation(t)
	parent := e.make(t, conv, nil)
	child := e.make(t, conv, ref(parent))

	next, err := e.tryMake(t, conv, `{"id_ref":"x"}`, app.ProposalMeta{Replaces: parent.ID})
	if err != nil {
		t.Fatal(err)
	}

	if got := e.column(t, child.ID, "refs")["/id_ref"]; got != next.ID {
		t.Fatalf("child refs = %v, want %s", got, next.ID)
	}

	e.confirmOK(t, next.ID)
	e.expectStatus(t, child.ID, "pending")
}

// lastProposalID returns the proposal_id of the last tool result of req.
func lastProposalID(req llm.Request) string {
	var id string

	for _, m := range req.Messages {
		for _, part := range m.Parts {
			if part.ToolResult == nil {
				continue
			}

			var out struct {
				ProposalID string `json:"proposal_id"`
			}
			if json.Unmarshal(part.ToolResult.Content, &out) == nil && out.ProposalID != "" {
				id = out.ProposalID
			}
		}
	}

	return id
}

// rows lists each proposal of conv, ordered by status, as status/attached or status/detached; the
// fixed clock gives the proposals of one turn the same creation instant.
func (e proposalEnv) rows(t *testing.T, conv uuid.UUID) string {
	t.Helper()

	rows, err := e.h.Pool.Query(
		t.Context(),
		`SELECT status, message_id IS NOT NULL FROM assistant_proposal
		 WHERE conversation_id = $1 ORDER BY status`,
		conv,
	)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()

	var got []string

	for rows.Next() {
		var (
			status   string
			attached bool
		)
		if err := rows.Scan(&status, &attached); err != nil {
			t.Fatal(err)
		}

		state := "detached"
		if attached {
			state = "attached"
		}

		got = append(got, status+"/"+state)
	}

	return fmt.Sprint(got)
}

func (e proposalEnv) count(t *testing.T) int {
	t.Helper()

	var n int
	if err := e.h.Pool.QueryRow(t.Context(), `SELECT count(*) FROM assistant_proposal`).
		Scan(&n); err != nil {
		t.Fatal(err)
	}

	return n
}

// proposeNote proposes note_for_test in conv and returns its ID.
func (e proposalEnv) proposeNote(t *testing.T, conv uuid.UUID) string {
	t.Helper()

	content, err := assistant.ProposeForTest(
		e.h.App.Assistant,
		t.Context(),
		e.h.OwnerID(),
		conv,
		"note_for_test",
		json.RawMessage(`{"text":"x"}`),
		app.ProposalMeta{},
	)
	if err != nil {
		t.Fatal(err)
	}

	var out proposed
	if err := json.Unmarshal(content, &out); err != nil {
		t.Fatal(err)
	}

	return out.ID
}

// S804: a record_transaction that repeats the account, date and amount of an open or executed
// proposal is refused; replaces or distinct accept it.
func TestRepeatedTransactionRefused(t *testing.T) {
	t.Parallel()
	e := newProposalEnv(t)
	conv := e.conversation(t)
	wallet := e.h.Account("Wallet", "asset", "cash", nil)
	rides := e.h.Account("Rides", "expense", "", nil)

	record := func(amount string, meta app.ProposalMeta) (proposed, error) {
		args := fmt.Sprintf(
			`{"date":"2026-10-20","description":"Uber","amount":%q,`+
				`"from_account_id":%q,"to_account_id":%q}`,
			amount,
			wallet,
			rides,
		)

		content, err := assistant.ProposeForTest(
			e.h.App.Assistant,
			t.Context(),
			e.h.OwnerID(),
			conv,
			"record_transaction",
			json.RawMessage(args),
			meta,
		)
		if err != nil {
			return proposed{}, err
		}

		var out proposed
		if err := json.Unmarshal(content, &out); err != nil {
			t.Fatal(err)
		}

		return out, nil
	}
	accepted := func(amount string, meta app.ProposalMeta) proposed {
		t.Helper()

		out, err := record(amount, meta)
		if err != nil {
			t.Fatalf("record %s: %v", amount, err)
		}

		return out
	}
	refused := func(amount, id, status string) {
		t.Helper()

		_, err := record(amount, app.ProposalMeta{})

		tf, ok := errors.AsType[*app.ToolFailure](err)
		if !ok || !strings.Contains(string(tf.Content), id) ||
			!strings.Contains(string(tf.Content), status) {
			t.Fatalf("record %s: err = %v", amount, err)
		}
	}

	first := accepted("6.00", app.ProposalMeta{})
	refused("6", first.ID, "pending")

	next := accepted("6", app.ProposalMeta{Replaces: first.ID})
	e.confirmOK(t, next.ID)
	refused("6.0", next.ID, "executed")

	accepted("6", app.ProposalMeta{Distinct: true})
	accepted("6.01", app.ProposalMeta{})
}
