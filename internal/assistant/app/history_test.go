package app_test

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/assistant/app"
	"github.com/andrelopes-code/equori/internal/assistant/domain"
)

func turns(n, userBytes, answerBytes int) []domain.Message {
	var out []domain.Message
	for range n {
		out = append(
			out,
			domain.Message{
				ID:      uuid.New(),
				Role:    domain.RoleUser,
				Content: strings.Repeat("u", userBytes),
			},
			domain.Message{
				ID:      uuid.New(),
				Role:    domain.RoleAssistant,
				Content: strings.Repeat("a", answerBytes),
			},
		)
	}

	return out
}

func TestHistory(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, 10, 23, 12, 0, 0, 0, time.UTC)
	t.Run("at most 6 turns", func(t *testing.T) {
		t.Parallel()

		if got := len(app.History(turns(8, 250, 250), nil, nil, now)); got != 12 {
			t.Fatalf("messages = %d, want 12", got)
		}
	})
	t.Run("at most 8000 bytes, a turn that does not fit is dropped", func(t *testing.T) {
		t.Parallel()

		if got := len(app.History(turns(3, 1500, 1500), nil, nil, now)); got != 4 {
			t.Fatalf("messages = %d, want 4", got)
		}
	})
	t.Run("proposal lines", func(t *testing.T) {
		t.Parallel()

		msgs := turns(1, 5, 5)
		executed, pending := uuid.New(), uuid.New()
		answer := msgs[1].ID
		got := app.History(msgs, []domain.Proposal{
			{
				ID:        executed,
				MessageID: answer,
				Tool:      "record_transaction",
				Status:    domain.ProposalExecuted,
				ExpiresAt: now.Add(time.Hour),
			},
			{
				ID:        pending,
				MessageID: answer,
				Tool:      "void_transaction",
				Status:    domain.ProposalPending,
				ExpiresAt: now.Add(-time.Minute),
			},
		}, nil, now)

		want := "aaaaa" + fmt.Sprintf(
			"\n[proposal %s record_transaction: executed]\n[proposal %s void_transaction: expired]",
			executed,
			pending,
		)
		if len(got) != 2 || got[1].Role != domain.RoleAssistant || got[1].Text != want {
			t.Fatalf("history = %+v, want assistant text %q", got, want)
		}
	})
	t.Run("replaced proposal line names its successor", func(t *testing.T) {
		t.Parallel()

		msgs := turns(1, 5, 5)
		old, next := uuid.New(), uuid.New()
		got := app.History(msgs, []domain.Proposal{{
			ID:         old,
			MessageID:  msgs[1].ID,
			Tool:       "record_transaction",
			Status:     domain.ProposalReplaced,
			ReplacedBy: next,
			ExpiresAt:  now.Add(time.Hour),
		}}, nil, now)

		want := "aaaaa" + fmt.Sprintf(
			"\n[proposal %s record_transaction: replaced by %s]",
			old,
			next,
		)
		if len(got) != 2 || got[1].Text != want {
			t.Fatalf("history = %+v, want assistant text %q", got, want)
		}
	})
	t.Run("suggested proposal lines with the id of the result", func(t *testing.T) {
		t.Parallel()

		msgs := turns(1, 5, 5)
		answer := msgs[1].ID
		a, b, c := uuid.New(), uuid.New(), uuid.New()
		future := now.Add(time.Hour)
		got := app.History(msgs, []domain.Proposal{
			{
				ID:        a,
				MessageID: answer,
				Tool:      "note_for_test",
				Status:    domain.ProposalExecuted,
				Suggested: true,
				Result:    []byte(`{"id":"42"}`),
				ExpiresAt: future,
			},
			{
				ID:        b,
				MessageID: answer,
				Tool:      "note_for_test",
				Status:    domain.ProposalExecuted,
				Result:    []byte(`{"id": 7}`),
				ExpiresAt: future,
			},
			{
				ID:        c,
				MessageID: answer,
				Tool:      "note_for_test",
				Status:    domain.ProposalRejected,
				Result:    []byte(`{"id":"9"}`),
				ExpiresAt: future,
			},
		}, nil, now)

		want := "aaaaa" + fmt.Sprintf(
			"\n[proposal %s note_for_test suggested: executed; id 42]\n[proposal %s note_for_test: executed; id 7]\n[proposal %s note_for_test: rejected]",
			a,
			b,
			c,
		)
		if len(got) != 2 || got[1].Text != want {
			t.Fatalf("history = %+v, want assistant text %q", got, want)
		}
	})
	// AQ11: a change that is still missing keeps its arguments, so "redo" covers all of them.
	t.Run("lines of missing changes with their arguments", func(t *testing.T) {
		t.Parallel()

		msgs := turns(1, 5, 5)
		done, expired, long := uuid.New(), uuid.New(), uuid.New()
		proposal := func(id uuid.UUID, status domain.ProposalStatus, args string) domain.Proposal {
			return domain.Proposal{
				ID:        id,
				MessageID: msgs[1].ID,
				Tool:      "note_for_test",
				Status:    status,
				Arguments: []byte(args),
				ExpiresAt: now.Add(-time.Minute),
			}
		}
		got := app.History(msgs, []domain.Proposal{
			proposal(done, domain.ProposalExecuted, `{"text":"a"}`),
			proposal(expired, domain.ProposalPending, `{"text":"b"}`),
			proposal(long, domain.ProposalStale, strings.Repeat("c", 700)),
		}, nil, now)

		want := "aaaaa" + fmt.Sprintf(
			"\n[proposal %s note_for_test: executed]"+
				"\n[proposal %s note_for_test: expired; arguments {\"text\":\"b\"}]"+
				"\n[proposal %s note_for_test: stale; arguments %s]",
			done, expired, long, strings.Repeat("c", 600),
		)
		if len(got) != 2 || got[1].Text != want {
			t.Fatalf("history = %+v, want assistant text %q", got, want)
		}
	})
	t.Run("view lines with the title and the columns", func(t *testing.T) {
		t.Parallel()

		msgs := turns(1, 5, 5)
		chart := `{"title":{"key":"assistantView.chart.title",` +
			`"params":{"title":{"text":"Entradas por mês"}}},` +
			`"rows":{"head":["assistantView.chart.period","Dias com entrada"],"rows":[]}}`
		got := app.History(msgs, nil, []domain.View{
			{MessageID: msgs[1].ID, Seq: 1, Form: "chart", Payload: []byte(chart)},
			{MessageID: msgs[1].ID, Seq: 2, Form: "budget", Payload: []byte(`{}`)},
			{MessageID: uuid.New(), Seq: 1, Form: "chart", Payload: []byte(chart)},
		}, now)

		want := "aaaaa" +
			"\n[view chart \"Entradas por mês\": Dias com entrada]" +
			"\n[view budget]"
		if len(got) != 2 || got[1].Text != want {
			t.Fatalf("history = %+v, want assistant text %q", got, want)
		}
	})
	t.Run("failed and canceled exchanges", func(t *testing.T) {
		t.Parallel()

		msgs := turns(2, 3, 3)
		msgs[1].Content, msgs[1].Outcome = "", domain.OutcomeFailed
		msgs[3].Content, msgs[3].Outcome = "", domain.OutcomeCanceled

		got := app.History(msgs, nil, nil, now)
		if len(got) != 4 || got[1].Text != app.NoAnswer || got[3].Text != app.NoAnswer {
			t.Fatalf("history = %+v, want 4 messages with %q answers", got, app.NoAnswer)
		}
	})
}
