package assistant_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/assistant"
	"github.com/andrelopes-code/equori/internal/assistant/app"
	"github.com/andrelopes-code/equori/internal/platform/auth"
	"github.com/andrelopes-code/equori/internal/platform/llm"
	"github.com/andrelopes-code/equori/internal/platform/llm/llmtest"
	"github.com/andrelopes-code/equori/internal/platform/locale"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

const chatModel = "gemini-3.5-flash"

func textStep(s string) llmtest.Step {
	return llmtest.Step{Model: chatModel, Response: llm.Response{
		Message: llm.Message{
			Role:  llm.RoleModel,
			Parts: []llm.Part{{Text: s}},
		},
		FinishReason: llm.FinishStop,
	}}
}

func callStep(name, args string) llmtest.Step {
	return llmtest.Step{Model: chatModel, Response: llm.Response{
		Message: llm.Message{
			Role:  llm.RoleModel,
			Parts: []llm.Part{{ToolCall: &llm.ToolCall{Name: name, Args: json.RawMessage(args)}}},
		},
		FinishReason: llm.FinishToolCalls,
	}}
}

type sseEvent struct {
	Name string
	Data string
}

func parseSSE(body []byte) []sseEvent {
	var out []sseEvent
	for _, block := range strings.Split(strings.TrimSpace(string(body)), "\n\n") {
		var e sseEvent
		for _, line := range strings.Split(block, "\n") {
			if v, ok := strings.CutPrefix(line, "event: "); ok {
				e.Name = v
			}

			if v, ok := strings.CutPrefix(line, "data: "); ok {
				e.Data = v
			}
		}

		out = append(out, e)
	}

	return out
}

type turnAnswer struct {
	ID        string `json:"id"`
	Role      string `json:"role"`
	Content   string `json:"content"`
	Outcome   string `json:"outcome"`
	Proposals []struct {
		Tool   string `json:"tool"`
		Status string `json:"status"`
	} `json:"proposals"`
}

func sendTurn(h *apitest.Harness, c *http.Client, body map[string]any) apitest.Response {
	return h.Call(c, http.MethodPost, "/api/v1/assistant/turns", body)
}

func eventNames(events []sseEvent) []string {
	names := make([]string, len(events))
	for i, e := range events {
		names[i] = e.Name
	}

	return names
}

func turnHarness(t *testing.T, p *llmtest.Provider, opts ...apitest.Option) *apitest.Harness {
	t.Helper()

	return apitest.New(
		t,
		append([]apitest.Option{apitest.LLM(p), apitest.Today("2026-10-23")}, opts...)...)
}

func conversationMessages(t *testing.T, h *apitest.Harness, id string) []turnAnswer {
	t.Helper()
	var d struct {
		Messages []turnAnswer `json:"messages"`
	}
	h.MustDo(http.MethodGet, "/api/v1/assistant/conversations/"+id, nil, http.StatusOK, &d)

	return d.Messages
}

func lastTurnLog(h *apitest.Harness) string {
	var last string
	for _, line := range strings.Split(h.Logs(), "\n") {
		if strings.Contains(line, `msg="assistant turn"`) {
			last = line
		}
	}

	return last
}

// S131: a read question streams turn, step and answer and stores both messages.
func TestTurnRead(t *testing.T) {
	t.Parallel()

	p := llmtest.New("aistudio", callStep("get_balances", `{}`), textStep("Saldo: R$ 10,00"))
	h := turnHarness(t, p)

	r := sendTurn(h, h.Client, map[string]any{"text": "Qual o saldo?", "page": "/cards"})
	if r.Status != http.StatusOK ||
		!strings.HasPrefix(r.Header.Get("Content-Type"), "text/event-stream") {
		t.Fatalf("status = %d, type = %q: %s", r.Status, r.Header.Get("Content-Type"), r.Body)
	}

	events := parseSSE(r.Body)
	if got := eventNames(events); !slices.Equal(got, []string{"turn", "step", "answer"}) {
		t.Fatalf("events = %v: %s", got, r.Body)
	}

	if events[1].Data != `{"tool":"get_balances"}` {
		t.Fatalf("step data = %s", events[1].Data)
	}

	var turn struct {
		ConversationID string `json:"conversation_id"`
	}
	if err := json.Unmarshal([]byte(events[0].Data), &turn); err != nil {
		t.Fatal(err)
	}

	var answer turnAnswer
	if err := json.Unmarshal([]byte(events[2].Data), &answer); err != nil {
		t.Fatal(err)
	}

	if answer.Content != "Saldo: R$ 10,00" || answer.Outcome != "answered" ||
		answer.Role != "assistant" {
		t.Fatalf("answer = %+v", answer)
	}

	if msgs := conversationMessages(
		t,
		h,
		turn.ConversationID,
	); len(msgs) != 2 || msgs[0].Role != "user" || msgs[0].Content != "Qual o saldo?" ||
		msgs[1].ID != answer.ID {
		t.Fatalf("messages = %+v", msgs)
	}

	req := p.Requests()[0].Request

	today := time.Date(2026, 10, 23, 0, 0, 0, 0, time.UTC)

	bare := app.Prompt(
		app.PromptInput{
			Today:  today,
			Locale: locale.Locale{Language: "pt", Region: "BR"},
			Page:   "/cards",
		},
	)
	if head, _, _ := strings.Cut(bare, "\n\nData\n"); !strings.HasPrefix(req.System, head) {
		t.Fatalf("system = %q, want prefix %q", req.System, head)
	}

	if !strings.Contains(req.System, "\n\nBook at the start of this turn\nlist_accounts: {") ||
		!strings.Contains(req.System, "\nlist_schedules: ") {
		t.Fatalf("system lacks the turn-start reads: %q", req.System)
	}

	var want, got []string
	for _, tl := range h.App.Tools.Tools() {
		// An internal tool is declared to no model (undo restore design, U7).
		if !tl.Spec().Internal {
			want = append(want, tl.Spec().Name)
		}
	}

	// show is the chat's own presentation tool, outside the tool set (answer views design, V2).
	want = append(want, "show")

	for _, tl := range req.Tools {
		got = append(got, tl.Name)
	}

	slices.Sort(want)

	if !slices.Equal(got, want) {
		t.Fatalf("tools = %v, want %v", got, want)
	}

	// The turn's log line counts steps and tool calls and carries no content (spec 14).
	line := lastTurnLog(h)
	if !strings.Contains(line, "steps=2") || !strings.Contains(line, "tool_calls=1") ||
		!strings.Contains(line, "outcome=answered") {
		t.Fatalf("turn log = %q", line)
	}

	if strings.Contains(h.Logs(), "Qual o saldo?") || strings.Contains(h.Logs(), "R$ 10,00") {
		t.Fatal("logs carry message text")
	}
}

// HA17 (amended 2026-11-16): the chat of a read member declares only the ReadOnly tools that need no
// role above read.
func TestTurnReadMemberTools(t *testing.T) {
	t.Parallel()

	p := llmtest.New("aistudio", textStep("ok"))
	h := turnHarness(t, p)
	reader := h.JoinAs("reader@example.com", h.OwnerID(), "read")

	r := sendTurn(h, reader, map[string]any{"text": "oi"})
	if r.Status != http.StatusOK {
		t.Fatalf("status = %d: %s", r.Status, r.Body)
	}

	var want []string
	for _, tl := range h.App.Tools.Tools() {
		if tl.Spec().Effect == tool.ReadOnly && tl.Spec().Role != auth.RoleOwner {
			want = append(want, tl.Spec().Name)
		}
	}

	// A reader presents its reads too (answer views design, V2).
	want = append(want, "show")
	slices.Sort(want)

	var got []string
	for _, d := range p.Requests()[0].Request.Tools {
		got = append(got, d.Name)
	}

	if !slices.Equal(got, want) {
		t.Errorf("declared tools = %v, want the ReadOnly tools below owner %v", got, want)
	}
}

// S132 through the turn: a write tool stores a pending proposal that the answer carries.
func TestTurnProposal(t *testing.T) {
	t.Parallel()

	p := llmtest.New(
		"aistudio",
		callStep("note_for_test", `{"text":"x"}`),
		textStep("Confirme no cartão."),
	)
	h := turnHarness(t, p, apitest.ExtraTools(newNoteFake().group()))
	r := sendTurn(h, h.Client, map[string]any{"text": "anota x"})

	events := parseSSE(r.Body)
	if r.Status != http.StatusOK || events[len(events)-1].Name != "answer" {
		t.Fatalf("status = %d: %s", r.Status, r.Body)
	}

	var answer turnAnswer
	if err := json.Unmarshal([]byte(events[len(events)-1].Data), &answer); err != nil {
		t.Fatal(err)
	}

	if len(answer.Proposals) != 1 || answer.Proposals[0].Status != "pending" ||
		answer.Proposals[0].Tool != "note_for_test" {
		t.Fatalf("proposals = %+v", answer.Proposals)
	}
}

// S137: every target cooling answers 429 before the stream and sends no request.
func TestTurnExhausted(t *testing.T) {
	t.Parallel()

	quota := func(model string) llmtest.Step {
		return llmtest.Step{Model: model, Err: &llm.QuotaError{RetryAfter: time.Hour}}
	}
	p := llmtest.New(
		"aistudio",
		quota("gemini-3.5-flash"),
		quota("gemini-3.5-flash-lite"),
		quota("gemini-3.1-flash-lite"),
	)
	h := turnHarness(t, p)
	ctx := auth.WithBooksID(t.Context(), h.OwnerID())
	_, _ = h.App.LLM.Use(assistant.ChatUse).
		Generate(ctx, llm.Request{Messages: []llm.Message{{Role: llm.RoleUser, Parts: []llm.Part{{Text: "x"}}}}})
	before := len(p.Requests())
	r := sendTurn(h, h.Client, map[string]any{"text": "oi"})
	h.ExpectProblem(r, http.StatusTooManyRequests, "assistant_exhausted", "")
	var d struct {
		RetryAt *time.Time `json:"retry_at"`
	}
	r.Decode(t, &d)

	if d.RetryAt == nil {
		t.Fatalf("no retry_at: %s", r.Body)
	}

	if n := len(p.Requests()) - before; n != 0 {
		t.Fatalf("provider received %d requests", n)
	}

	var list struct {
		Items []json.RawMessage `json:"items"`
	}
	h.MustDo(http.MethodGet, "/api/v1/assistant/conversations", nil, http.StatusOK, &list)

	if len(list.Items) != 0 {
		t.Fatalf("conversations = %d", len(list.Items))
	}
}

func TestTurnUnavailable(t *testing.T) {
	t.Parallel()
	h := apitest.New(t)
	h.ExpectProblem(
		sendTurn(h, h.Client, map[string]any{"text": "oi"}),
		http.StatusServiceUnavailable,
		"assistant_unavailable",
		"",
	)
}

// S139: the first target answers a tool call, then fails for quota; the turn restarts on the second.
func TestTurnFallback(t *testing.T) {
	t.Parallel()

	p := llmtest.New(
		"aistudio",
		callStep("get_balances", `{}`),
		llmtest.Step{Model: chatModel, Err: &llm.QuotaError{RetryAfter: time.Hour}},
		llmtest.Step{
			Model:    "gemini-3.5-flash-lite",
			Response: callStep("get_balances", `{}`).Response,
		},
		llmtest.Step{Model: "gemini-3.5-flash-lite", Response: textStep("ok").Response},
	)
	h := turnHarness(t, p)
	r := sendTurn(h, h.Client, map[string]any{"text": "saldo"})
	events := parseSSE(r.Body)
	last := events[len(events)-1]

	var answer turnAnswer
	if last.Name != "answer" || json.Unmarshal([]byte(last.Data), &answer) != nil ||
		answer.Content != "ok" {
		t.Fatalf("events = %s", r.Body)
	}

	if line := lastTurnLog(h); !strings.Contains(line, "restarted=true") {
		t.Fatalf("turn log = %q", line)
	}
}

// Spec 2026-11-03 §8: an output above 12 KiB and a failed read are replaced by a line that names the tool.
func TestTurnBookTooLong(t *testing.T) {
	t.Parallel()

	p := llmtest.New("aistudio", textStep("ok"))
	h := turnHarness(t, p)
	bookTools(t, h, strings.Repeat("a", 13*1024))

	r := sendTurn(h, h.Client, map[string]any{"text": "saldo"})
	if r.Status != http.StatusOK {
		t.Fatalf("status = %d: %s", r.Status, r.Body)
	}

	system := p.Requests()[0].Request.System
	if !strings.Contains(
		system,
		"\nlist_accounts: (too long; call list_accounts)\nlist_schedules: (unavailable; call list_schedules)\n",
	) {
		t.Fatalf("system lacks the replacement lines: %q", system)
	}
}

type bookOut struct {
	Text string `json:"text"`
}

// bookTools replaces the chat tools by a list_accounts that returns text and a list_schedules that fails.
func bookTools(t *testing.T, h *apitest.Harness, text string) {
	t.Helper()

	reg, err := tool.NewRegistry(slog.New(slog.DiscardHandler), tool.Group{Tools: []tool.Tool{
		tool.New(
			tool.Spec{Name: "list_accounts", Description: "Lists accounts.", Effect: tool.ReadOnly},
			func(context.Context, int64, struct{}) (bookOut, error) { return bookOut{Text: text}, nil },
		),
		tool.New(
			tool.Spec{
				Name:        "list_schedules",
				Description: "Lists schedules.",
				Effect:      tool.ReadOnly,
			},
			func(context.Context, int64, struct{}) (bookOut, error) {
				return bookOut{}, tool.InvalidArgument("x", "broken")
			},
		),
	}})
	if err != nil {
		t.Fatal(err)
	}

	set, err := reg.Select("list_accounts", "list_schedules")
	if err != nil {
		t.Fatal(err)
	}

	if err := h.App.Assistant.UseTools(set); err != nil {
		t.Fatal(err)
	}
}

// S140: the last allowed step forbids tool calls and its answer has outcome step_limit.
func TestTurnStepLimit(t *testing.T) {
	t.Parallel()

	steps := make([]llmtest.Step, app.MaxSteps)
	for i := range steps {
		steps[i] = callStep("get_balances", `{}`)
	}

	p := llmtest.New("aistudio", steps...)
	h := turnHarness(t, p)
	r := sendTurn(h, h.Client, map[string]any{"text": "saldo"})
	events := parseSSE(r.Body)

	var answer turnAnswer
	if last := events[len(events)-1]; last.Name != "answer" ||
		json.Unmarshal([]byte(last.Data), &answer) != nil ||
		answer.Outcome != "step_limit" {
		t.Fatalf("events = %s", r.Body)
	}

	reqs := p.Requests()
	if len(reqs) != app.MaxSteps || reqs[app.MaxSteps-1].Request.ToolChoice != llm.ToolChoiceNone ||
		reqs[0].Request.ToolChoice != llm.ToolChoiceAuto {
		t.Fatalf(
			"requests = %d, last tool choice = %q",
			len(reqs),
			reqs[len(reqs)-1].Request.ToolChoice,
		)
	}
}

func TestTurnFailed(t *testing.T) {
	t.Parallel()

	p := llmtest.New("aistudio", llmtest.Step{Model: chatModel, Err: llm.ErrInvalidRequest})
	h := turnHarness(t, p)
	r := sendTurn(h, h.Client, map[string]any{"text": "oi"})

	events := parseSSE(r.Body)
	if r.Status != http.StatusOK || !slices.Equal(eventNames(events), []string{"turn", "error"}) {
		t.Fatalf("status = %d: %s", r.Status, r.Body)
	}

	var problem struct {
		Code string `json:"code"`
	}
	if err := json.Unmarshal(
		[]byte(events[1].Data),
		&problem,
	); err != nil ||
		problem.Code != "assistant_failed" {
		t.Fatalf("error event = %s", events[1].Data)
	}

	var turn struct {
		ConversationID string `json:"conversation_id"`
	}
	if err := json.Unmarshal([]byte(events[0].Data), &turn); err != nil {
		t.Fatal(err)
	}

	msgs := conversationMessages(t, h, turn.ConversationID)
	if len(msgs) != 2 || msgs[0].Role != "user" || msgs[1].Role != "assistant" ||
		msgs[1].Outcome != "failed" ||
		msgs[1].Content != "" {
		t.Fatalf("messages = %+v", msgs)
	}
}

// AQ10: the error event carries the message of the provider as the problem detail and as
// provider_message; without a message the detail stays.
func TestTurnFailedCarriesTheMessageOfTheProvider(t *testing.T) {
	t.Parallel()

	const generic = "the language model provider refused the request"

	tests := []struct {
		name         string
		err          error
		wantDetail   string
		wantProvider string
	}{
		{
			name: "message",
			err: fmt.Errorf(
				"anthropic chat: %w",
				llm.NewRefusalError(
					400,
					"invalid_request_error",
					"Your credit balance is too low.",
				),
			),
			wantDetail:   generic + ": Your credit balance is too low.",
			wantProvider: "Your credit balance is too low.",
		},
		{
			name:       "no message",
			err:        fmt.Errorf("anthropic chat: %w", llm.NewRefusalError(400, "", "")),
			wantDetail: generic,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			p := llmtest.New("aistudio", llmtest.Step{Model: chatModel, Err: tt.err})
			h := turnHarness(t, p)
			r := sendTurn(h, h.Client, map[string]any{"text": "oi"})

			events := parseSSE(r.Body)
			if r.Status != http.StatusOK ||
				!slices.Equal(eventNames(events), []string{"turn", "error"}) {
				t.Fatalf("status = %d: %s", r.Status, r.Body)
			}

			var problem struct {
				Code            string `json:"code"`
				Detail          string `json:"detail"`
				ProviderMessage string `json:"provider_message"`
			}
			if err := json.Unmarshal([]byte(events[1].Data), &problem); err != nil {
				t.Fatal(err)
			}

			if problem.Code != "assistant_failed" || problem.Detail != tt.wantDetail ||
				problem.ProviderMessage != tt.wantProvider {
				t.Fatalf("error event = %s", events[1].Data)
			}
		})
	}
}

type blockingProvider struct {
	entered chan struct{}
	calls   atomic.Int64
}

func (*blockingProvider) Name() string { return "aistudio" }

func (b *blockingProvider) Generate(
	ctx context.Context,
	_ string,
	_ llm.Request,
) (llm.Response, error) {
	b.calls.Add(1)
	close(b.entered)
	<-ctx.Done()

	return llm.Response{}, ctx.Err()
}

// Review focus 2, amended by E11: a disconnect stops the turn and stores a canceled answer.
func TestTurnClientDisconnect(t *testing.T) {
	t.Parallel()

	bp := &blockingProvider{entered: make(chan struct{})}
	h := turnHarness(t, nil, apitest.LLM(bp))

	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()

	body, _ := json.Marshal(map[string]any{"text": "oi"})

	req, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		h.URL()+"/api/v1/assistant/turns",
		bytes.NewReader(body),
	)
	if err != nil {
		t.Fatal(err)
	}

	req.Header.Set("Content-Type", "application/json")

	//nolint:gosec // the harness's own server
	resp, err := h.Client.Do(req)
	if err != nil {
		t.Fatal(err)
	}

	buf := make([]byte, 4096)

	n, err := resp.Body.Read(buf)
	if err != nil || !strings.Contains(string(buf[:n]), "event: turn") {
		t.Fatalf("first read = %q, %v", buf[:n], err)
	}

	<-bp.entered
	cancel()

	_, _ = io.Copy(io.Discard, resp.Body)
	_ = resp.Body.Close()
	h.Close()

	if line := lastTurnLog(h); !strings.Contains(line, "outcome=canceled") {
		t.Fatalf("turn log = %q, want outcome=canceled", line)
	}

	var outcome string
	if err := h.Pool.QueryRow(t.Context(), `SELECT outcome FROM assistant_message WHERE role = 'assistant'`).
		Scan(&outcome); err != nil ||
		outcome != "canceled" {
		t.Fatalf("assistant outcome = %q, %v", outcome, err)
	}

	var count int
	if err := h.Pool.QueryRow(t.Context(), `SELECT count(*) FROM assistant_message WHERE role = 'user'`).
		Scan(&count); err != nil ||
		count != 1 {
		t.Fatalf("user messages = %d, %v", count, err)
	}
}

// S136: another book's conversation is not found.
func TestTurnOtherUserConversation(t *testing.T) {
	t.Parallel()

	p := llmtest.New("aistudio", textStep("ok"), textStep("ok"))
	h := turnHarness(t, p)
	r := sendTurn(h, h.Client, map[string]any{"text": "oi"})

	var turn struct {
		ConversationID string `json:"conversation_id"`
	}
	if err := json.Unmarshal([]byte(parseSSE(r.Body)[0].Data), &turn); err != nil {
		t.Fatal(err)
	}

	other := h.Login("other@example.com")
	h.ExpectProblem(
		sendTurn(h, other, map[string]any{"conversation_id": turn.ConversationID, "text": "oi"}),
		http.StatusNotFound,
		"conversation_not_found",
		"",
	)
	h.ExpectProblem(
		h.Call(other, http.MethodGet, "/api/v1/assistant/conversations/"+turn.ConversationID, nil),
		http.StatusNotFound,
		"conversation_not_found",
		"",
	)
}

// U3, design 2026-10-26 E6, E7: transient failures on every target make the turn wait once, never a usage limit.
func TestTurnTransientIsNotALimit(t *testing.T) {
	t.Parallel()

	transient := func(model string) llmtest.Step {
		return llmtest.Step{Model: model, Err: fmt.Errorf("500: %w", llm.ErrTransient)}
	}
	harness := func(t *testing.T, p *llmtest.Provider) (*apitest.Harness, *[]time.Time) {
		var mu sync.Mutex
		now := time.Date(2026, 10, 23, 12, 0, 0, 0, time.UTC)
		var waits []time.Time
		h := turnHarness(t, p,
			apitest.Clock(func() time.Time { mu.Lock(); defer mu.Unlock(); return now }),
			apitest.LLMWait(func(_ context.Context, until time.Time) error {
				mu.Lock()
				defer mu.Unlock()

				waits = append(waits, until)
				now = until

				return nil
			}))

		return h, &waits
	}
	steps := []llmtest.Step{
		transient("gemini-3.5-flash"),
		transient("gemini-3.5-flash-lite"),
		transient("gemini-3.1-flash-lite"),
	}
	t.Run("waits and answers", func(t *testing.T) {
		t.Parallel()
		h, waits := harness(
			t,
			llmtest.New("aistudio", append(slices.Clone(steps), textStep("ok"))...),
		)
		r := sendTurn(h, h.Client, map[string]any{"text": "oi"})

		events := parseSSE(r.Body)
		if r.Status != http.StatusOK ||
			!slices.Equal(eventNames(events), []string{"turn", "answer"}) {
			t.Fatalf("status = %d: %s", r.Status, r.Body)
		}

		var answer turnAnswer
		if err := json.Unmarshal(
			[]byte(events[1].Data),
			&answer,
		); err != nil ||
			answer.Content != "ok" {
			t.Fatalf("answer = %s", events[1].Data)
		}

		var chat struct {
			Available bool `json:"available"`
		}
		h.MustDo(http.MethodGet, "/api/v1/assistant/chat", nil, http.StatusOK, &chat)

		if !chat.Available || len(*waits) != 1 {
			t.Fatalf("available = %v, waits = %v", chat.Available, *waits)
		}
	})
	t.Run("transient cooldowns are not stored as a limit", func(t *testing.T) {
		t.Parallel()
		h, _ := harness(t, llmtest.New("aistudio", append(slices.Clone(steps), textStep("ok"))...))
		ctx := auth.WithBooksID(t.Context(), h.OwnerID())

		_, _ = h.App.LLM.Use(assistant.ChatUse).
			Generate(ctx, llm.Request{Messages: []llm.Message{{Role: llm.RoleUser, Parts: []llm.Part{{Text: "x"}}}}})
		if r := sendTurn(h, h.Client, map[string]any{"text": "oi"}); r.Status != http.StatusOK {
			t.Fatalf("status = %d: %s", r.Status, r.Body)
		}
	})
}

// G2, design 2026-10-26 E4; Review Focus 3 of phase 2: the text of a call that asked for tools
// streams as delta and never reaches the stored answer.
func TestTurnStreamsText(t *testing.T) {
	t.Parallel()

	call := callStep("get_balances", `{}`)
	call.Chunks = []string{"Vou ver."}
	answer := textStep("Saldo: R$ 10,00")
	answer.Chunks = []string{"Saldo: ", "R$ 10,00"}
	h := turnHarness(t, llmtest.New("aistudio", call, answer))
	r := sendTurn(h, h.Client, map[string]any{"text": "Qual o saldo?"})

	events := parseSSE(r.Body)
	if got := eventNames(
		events,
	); !slices.Equal(
		got,
		[]string{"turn", "delta", "step", "delta", "delta", "answer"},
	) {
		t.Fatalf("events = %v: %s", got, r.Body)
	}

	for i, want := range map[int]string{1: `{"text":"Vou ver."}`, 3: `{"text":"Saldo: "}`, 4: `{"text":"R$ 10,00"}`} {
		if events[i].Data != want {
			t.Fatalf("event %d data = %s, want %s", i, events[i].Data, want)
		}
	}

	var stored turnAnswer
	if err := json.Unmarshal(
		[]byte(events[5].Data),
		&stored,
	); err != nil ||
		stored.Content != "Saldo: R$ 10,00" {
		t.Fatalf("answer = %s", events[5].Data)
	}
}

func TestTurnNamesAccountsWithAWarning(t *testing.T) {
	t.Parallel()

	p := llmtest.New("aistudio", textStep("ok"))
	h := turnHarness(t, p)
	checking := h.Account("Checking", "asset", "checking", nil)
	salary := h.Account("Salary", "income", "", nil)

	h.Record("2026-10-01", apitest.Posting(checking, 320327), apitest.Posting(salary, -320327))
	h.MustDo(
		http.MethodPost,
		"/api/v1/accounts/"+checking+"/balance-assertions",
		map[string]any{
			"date":   "2026-10-20",
			"amount": apitest.BRL(320117),
		},
		http.StatusCreated,
		nil,
	)

	r := sendTurn(h, h.Client, map[string]any{"text": "Saldo?"})
	if r.Status != http.StatusOK {
		t.Fatalf("status = %d: %s", r.Status, r.Body)
	}

	want := "\n\nAccounts with a warning\n- Checking: open difference of -2.10 BRL on 2026-10-20.\n" +
		"State the warning of an account once in the conversation, in one sentence, in an answer that states its balance. " +
		"Leave it out of every other answer.\n\nChanges"
	if got := p.Requests()[0].Request.System; !strings.Contains(got, want) {
		t.Fatalf("system lacks the block %q: %q", want, got)
	}
}
