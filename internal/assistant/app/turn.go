package app

import (
	"context"
	"errors"
	"fmt"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/assistant/domain"
	"github.com/andrelopes-code/equori/internal/platform/clock"
	"github.com/andrelopes-code/equori/internal/platform/locale"
)

const (
	MaxSteps       = 12
	TurnTimeout    = 150 * time.Second
	WriteDeadline  = 180 * time.Second
	chatUseID      = "assistant.chat"
	outcomeFailed  = "failed"
	outcomeCancel  = "canceled"
	outcomeExhaust = "exhausted"
	outcomeUnavail = "unavailable"
)

var (
	ErrChatUnavailable = errors.New("no language model provider serves the assistant")
	ErrTurnFailed      = errors.New("the language model provider refused the request")
	ErrInvalidText     = errors.New("the message must have between 1 and 4000 characters")
	ErrTooManyFiles    = errors.New("a message carries at most 5 files")
)

// RefusedError is ErrTurnFailed with what the provider said about the refusal. Message is for
// the member who sent the request; Error leaves it out because errors are logged.
type RefusedError struct {
	Message string
	Err     error
}

func (e *RefusedError) Error() string { return e.Err.Error() }

func (e *RefusedError) Unwrap() error { return e.Err }

// AgentRequest is what the agent sends to the model: the prompt, the earlier turns and the book's text.
// Deadline is the instant the turn ends, on the instance clock.
type AgentRequest struct {
	System   string
	History  []HistoryMessage
	Text     string
	Files    []FilePart
	Deadline time.Time
}

// FilePart is the content of a file of the message the model reads (assistant parity design, F5).
type FilePart struct {
	MediaType string
	Data      []byte
}

// AgentResult is the final answer of an agent run and what the run cost.
type AgentResult struct {
	Text                      string
	StepLimit, Restarted      bool
	Steps, ToolCalls          int
	InputTokens, OutputTokens int
	ProviderName, Model       string
	// WebSearches counts the searches the provider ran, and Sources holds the pages the answer
	// cites (web search design, S4).
	WebSearches int
	Sources     []WebSource
}

// UseNotices sets the lookup of the accounts the system prompt names (A152).
func (s *Service) UseNotices(n func(context.Context, int64) ([]AccountNotice, error)) {
	s.notices = n
}

// UseAgent sets the agent and the profile lookup the chat needs; the chat does not run without them.
func (s *Service) UseAgent(a Agent, profile func(context.Context, int64) (locale.Locale, error)) {
	s.agent, s.profile = a, profile
}

type AnsweredMessage struct {
	Message   domain.Message
	Proposals []domain.Proposal
}

type TurnInput struct {
	ConversationID uuid.UUID // Nil starts a conversation
	Text, Page     string
	FileIDs        []uuid.UUID // unsent files the message carries (F2)
	Target         *TargetChoice
}

func truncateRunes(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}

	return string([]rune(s)[:n])
}

// Turn runs one book message through the model and reports through ev (spec 6). An error returned before ev.Turn
// has been called leaves the stream unstarted; after it, failures reach ev.Error.
func (s *Service) Turn(
	ctx context.Context,
	booksID, memberID int64,
	in TurnInput,
	ev TurnEvents,
) error {
	ctx = withChoice(ctx, chatUseID, in.Target)

	text, files, parts, err := s.turnMessage(ctx, booksID, memberID, in)
	if err != nil {
		return err
	}

	now := s.now()
	conv := newConversation(in.ConversationID, turnTitle(text, files), now)

	history, err := s.conversationHistory(ctx, booksID, memberID, in.ConversationID, now)
	if err != nil {
		return err
	}

	if err := s.requireChat(ctx, booksID, in.ConversationID, now); err != nil {
		return err
	}

	prof, notices, err := s.promptInputs(ctx, booksID)
	if err != nil {
		return err
	}

	conv, userMsg, err := s.storeUserMessage(ctx, booksID, memberID, in, conv, text, now)
	if err != nil {
		return err
	}

	userMsg.Files = files

	ev.Turn(conv.ID, userMsg.ID)

	req := s.agentRequest(
		ctx,
		booksID,
		in,
		userMsg.TextForModel(),
		parts,
		prof,
		notices,
		s.bookReads(ctx, booksID),
		history,
	)

	return s.runTurn(ctx, ev, booksID, memberID, conv.ID, req, now)
}

// newConversation is the conversation of a turn; a turn that starts one gets its ID when it is stored.
func newConversation(id uuid.UUID, title string, now time.Time) domain.Conversation {
	return domain.Conversation{ID: id, Title: title, CreatedAt: now, UpdatedAt: now}
}

// runTurn runs the agent on req and stores its answer or its failure.
func (s *Service) runTurn(
	ctx context.Context,
	ev TurnEvents,
	booksID, memberID int64,
	conversationID uuid.UUID,
	req AgentRequest,
	now time.Time,
) error {
	state := &turnState{conversationID: conversationID}

	runCtx, cancel := context.WithTimeout(context.WithValue(ctx, turnKey{}, state), TurnTimeout)
	defer cancel()

	discard := func() { s.discardProposals(ctx, booksID, state) }

	res, err := s.agent.Run(runCtx, booksID, req, ev.Step, ev.Delta, discard)
	if err != nil {
		return s.failTurn(ctx, ev, booksID, conversationID, state, res, err, now)
	}

	return s.answerTurn(ctx, ev, booksID, memberID, conversationID, state, res, now)
}

// conversationHistory is the history of a conversation at now (spec 5.3); a new conversation has none.
func (s *Service) conversationHistory(
	ctx context.Context,
	booksID, memberID int64,
	conversationID uuid.UUID,
	now time.Time,
) ([]HistoryMessage, error) {
	if conversationID == uuid.Nil {
		return nil, nil
	}

	messages, proposals, err := s.loadConversation(ctx, booksID, memberID, conversationID)
	if err != nil {
		return nil, err
	}

	views, err := s.repo.Views(ctx, booksID, conversationID)
	if err != nil {
		return nil, err
	}

	return History(messages, proposals, views, now), nil
}

// storeUserMessage creates the conversation when the turn starts one and appends the book's text to it.
func (s *Service) storeUserMessage(
	ctx context.Context,
	booksID, memberID int64,
	in TurnInput,
	conv domain.Conversation,
	text string,
	now time.Time,
) (domain.Conversation, domain.Message, error) {
	if in.ConversationID == uuid.Nil {
		conv.ID = uuid.New()
		if err := s.repo.CreateConversation(ctx, booksID, memberID, conv); err != nil {
			return conv, domain.Message{}, err
		}
	}

	userMsg, err := s.repo.AppendUserMessage(ctx, booksID, memberID, domain.Message{
		ID:             uuid.New(),
		ConversationID: conv.ID,
		Role:           domain.RoleUser,
		Content:        text,
		CreatedAt:      now,
	}, in.FileIDs)

	return conv, userMsg, err
}

// agentRequest builds the prompt, the history and the deadline of the turn.
func (s *Service) agentRequest(
	ctx context.Context,
	booksID int64,
	in TurnInput,
	text string,
	files []FilePart,
	prof locale.Locale,
	notices []AccountNotice,
	book []BookRead,
	history []HistoryMessage,
) AgentRequest {
	return AgentRequest{
		System: Prompt(PromptInput{
			Today:   clock.DateOf(s.now(), clock.Location(ctx)),
			Locale:  prof,
			Page:    in.Page,
			Notices: notices,
			Book:    book,
			Web:     s.chatHolds(ctx, booksID, domain.CapWebSearch),
		}),
		History:  history,
		Text:     text,
		Files:    files,
		Deadline: s.now().Add(TurnTimeout),
	}
}

// loadConversation checks the conversation belongs to the member and reads its messages and proposals.
func (s *Service) loadConversation(
	ctx context.Context,
	booksID, memberID int64,
	conversationID uuid.UUID,
) ([]domain.Message, []domain.Proposal, error) {
	if _, err := s.repo.Conversation(ctx, booksID, memberID, conversationID); err != nil {
		return nil, nil, err
	}

	messages, err := s.repo.Messages(ctx, booksID, conversationID)
	if err != nil {
		return nil, nil, err
	}

	files, err := s.repo.ConversationFiles(ctx, booksID, conversationID)
	if err != nil {
		return nil, nil, err
	}

	attachFiles(messages, files)

	proposals, err := s.repo.Proposals(ctx, booksID, conversationID)
	if err != nil {
		return nil, nil, err
	}

	return messages, proposals, nil
}

// requireChat returns an error, after logging the turn, when the chat is exhausted or unavailable.
func (s *Service) requireChat(
	ctx context.Context,
	booksID int64,
	conversationID uuid.UUID,
	now time.Time,
) error {
	use, ok := s.use(chatUseID)
	if !ok {
		return errors.New("use assistant.chat is not declared")
	}

	st, err := s.ChatState(ctx, booksID, use)
	if err != nil {
		return err
	}

	if !st.Available {
		if !st.RetryAt.IsZero() {
			s.logTurn(ctx, booksID, conversationID, outcomeExhaust, AgentResult{}, now)
			return &LimitError{RetryAt: st.RetryAt}
		}

		s.logTurn(ctx, booksID, conversationID, outcomeUnavail, AgentResult{}, now)

		return ErrChatUnavailable
	}

	return nil
}

// promptInputs reads the book's locale and the account notices the system prompt names.
func (s *Service) promptInputs(
	ctx context.Context,
	booksID int64,
) (locale.Locale, []AccountNotice, error) {
	prof, err := s.profile(ctx, booksID)
	if err != nil {
		return prof, nil, fmt.Errorf("read profile: %w", err)
	}

	var notices []AccountNotice
	if s.notices != nil {
		if notices, err = s.notices(ctx, booksID); err != nil {
			return prof, notices, fmt.Errorf("read account notices: %w", err)
		}
	}

	return prof, notices, nil
}
