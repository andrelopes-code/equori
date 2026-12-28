package app

import (
	"bytes"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/assistant/domain"
)

const (
	HistoryBytes = 8000
	HistoryTurns = 6
	NoAnswer     = "[no answer]" // text of a failed or canceled answer (design 2026-10-26 E12)

	maxLineArguments = 600
)

// historyLines matches the lines History adds to an answer. A model that reads them in its earlier
// answers may write one itself (quality design 2026-12-28, AQ5).
var historyLines = regexp.MustCompile(`(?m)^\[(?:proposal|view) .*\]\s*$`)

// HistoryMessage is one earlier message sent to the model as text.
type HistoryMessage struct {
	Role domain.Role
	Text string
}

// History applies spec 5.3: the latest turns that fit HistoryBytes, at most HistoryTurns, oldest first. A turn is
// a user message with its answer; a user message without an answer is left out. Each proposal of an answer
// adds a line with its status at now; each view of an answer adds a line with its form, title and columns.
func History(
	messages []domain.Message,
	proposals []domain.Proposal,
	views []domain.View,
	now time.Time,
) []HistoryMessage {
	turns := historyTurns(messages, proposals, views, now)
	from := historyStart(turns)

	out := make([]HistoryMessage, 0, 2*(len(turns)-from))
	for _, t := range turns[from:] {
		out = append(out, t[0], t[1])
	}

	return out
}

// historyTurns pairs each user message with the answer that follows it.
func historyTurns(
	messages []domain.Message,
	proposals []domain.Proposal,
	views []domain.View,
	now time.Time,
) [][2]HistoryMessage {
	var turns [][2]HistoryMessage
	for i := 0; i+1 < len(messages); i++ {
		u, a := messages[i], messages[i+1]
		if u.Role != domain.RoleUser || a.Role != domain.RoleAssistant {
			continue
		}

		text := a.Content
		if a.Outcome == domain.OutcomeFailed || a.Outcome == domain.OutcomeCanceled {
			text = NoAnswer
		}

		text += proposalLines(a, proposals, now) + viewLines(a, views)

		if strings.TrimSpace(text) == "" {
			continue
		}

		turns = append(
			turns,
			[2]HistoryMessage{{domain.RoleUser, u.TextForModel()}, {domain.RoleAssistant, text}},
		)
	}

	return turns
}

// proposalLines is the line of each proposal of answer a, each preceded by a newline.
func proposalLines(a domain.Message, proposals []domain.Proposal, now time.Time) string {
	var text string

	for _, p := range proposals {
		if p.MessageID != a.ID {
			continue
		}

		status := string(p.Status)
		if p.Expired(now) {
			status = "expired"
		}

		text += "\n" + historyLine(p, status)
	}

	return text
}

// viewLines is the line of each view of answer a, each preceded by a newline. A line names what
// the member saw, never a figure: `[view <form>[ "<title>"][: <column>, ...]]`.
func viewLines(a domain.Message, views []domain.View) string {
	var text string

	for _, v := range views {
		if v.MessageID == a.ID {
			text += "\n" + viewLine(v)
		}
	}

	return text
}

// historyStart is the index of the first turn that fits HistoryBytes and HistoryTurns.
func historyStart(turns [][2]HistoryMessage) int {
	size, from := 0, len(turns)
	for from > 0 && len(turns)-from < HistoryTurns {
		n := len(turns[from-1][0].Text) + len(turns[from-1][1].Text)
		if size+n > HistoryBytes {
			break
		}

		size += n
		from--
	}

	return from
}

// historyLine is `[proposal <id> <tool>[ suggested]: <status>[; id <value>][; arguments <json>]]`;
// the id is the one at /id of the result of an executed proposal, and the arguments are those of a
// change that is still missing, so a later turn can propose it again (AQ11).
func historyLine(p domain.Proposal, status string) string {
	line := fmt.Sprintf("[proposal %s %s", p.ID, p.Tool)
	if p.Suggested {
		line += " suggested"
	}

	line += ": " + status
	if p.Status == domain.ProposalReplaced && p.ReplacedBy != uuid.Nil {
		line += " by " + p.ReplacedBy.String()
	}

	if p.Status == domain.ProposalExecuted {
		if id := resultID(p.Result); id != "" {
			line += "; id " + id
		}
	}

	if missing(p.Status) && len(p.Arguments) > 0 {
		line += "; arguments " + truncateRunes(string(p.Arguments), maxLineArguments)
	}

	return line + "]"
}

// missing tells whether a proposal of this status left its change out of the book.
func missing(status domain.ProposalStatus) bool {
	switch status {
	case domain.ProposalPending, domain.ProposalWaiting, domain.ProposalStale,
		domain.ProposalFailed, domain.ProposalBlocked, domain.ProposalRejected:
		return true
	default:
		return false
	}
}

// answerText is the text of an answer without the lines History adds.
func answerText(text string) string {
	return truncateRunes(
		strings.TrimSpace(historyLines.ReplaceAllString(text, "")),
		domain.MaxAnswer,
	)
}

// resultID returns the string, or the number in its JSON text, at /id of result; otherwise "".
func resultID(result []byte) string {
	var r struct {
		ID any `json:"id"`
	}

	dec := json.NewDecoder(bytes.NewReader(result))
	dec.UseNumber()

	if dec.Decode(&r) != nil {
		return ""
	}

	switch v := r.ID.(type) {
	case string:
		return v
	case json.Number:
		return v.String()
	}

	return ""
}

// viewLine reads the title the model wrote and the column heads that are not catalog keys.
func viewLine(v domain.View) string {
	var p struct {
		Title struct {
			Params struct {
				Title struct {
					Text string `json:"text"`
				} `json:"title"`
			} `json:"params"`
		} `json:"title"`
		Rows struct {
			Head []string `json:"head"`
		} `json:"rows"`
	}

	_ = json.Unmarshal(v.Payload, &p)

	line := "[view " + v.Form
	if t := p.Title.Params.Title.Text; t != "" {
		line += fmt.Sprintf(" %q", t)
	}

	var heads []string

	for _, h := range p.Rows.Head {
		if !strings.HasPrefix(h, "assistantView.") {
			heads = append(heads, h)
		}
	}

	if len(heads) > 0 {
		line += ": " + strings.Join(heads, ", ")
	}

	return line + "]"
}
