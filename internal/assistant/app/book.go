package app

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/andrelopes-code/equori/internal/platform/auth"
)

const maxBookOutput = 12 * 1024

// turnStart is the reads every turn starts with. Label is what the prompt calls the output.
var turnStart = []struct{ label, tool, args string }{
	{"list_accounts", "list_accounts", `{}`},
	{"list_schedules", "list_schedules", `{}`},
	{
		"search_transactions uncategorized",
		"search_transactions",
		`{"uncategorized":true,"limit":10}`,
	},
}

// bookReads calls the turn-start reads of spec 2026-11-03 §8 and AQ8, and replaces an output that is too
// long or a failed call by a line that names the tool.
func (s *Service) bookReads(ctx context.Context, booksID int64) []BookRead {
	ctx = auth.WithBooksID(ctx, booksID)
	reads := make([]BookRead, 0, len(turnStart))

	for _, r := range turnStart {
		res, err := s.tools.Call(ctx, r.tool, json.RawMessage(r.args))

		text := string(res.Content)
		if err != nil || res.IsError {
			text = fmt.Sprintf("(unavailable; call %s)", r.tool)
		} else if len(res.Content) > maxBookOutput {
			text = fmt.Sprintf("(too long; call %s)", r.tool)
		}

		reads = append(reads, BookRead{Tool: r.label, Text: text})
	}

	return reads
}
