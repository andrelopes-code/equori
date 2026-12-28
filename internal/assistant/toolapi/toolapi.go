// Package toolapi declares the assistant module's tools for language models (ADR 012).
package toolapi

import (
	"context"

	"github.com/andrelopes-code/equori/internal/assistant/guide"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// HelpPages returns the help pages of a topic for the member of the context.
type HelpPages func(ctx context.Context, booksID int64, topic string) ([]guide.Page, error)

func Tools(
	screens []guide.Screen,
	pages HelpPages,
	calculators []Calculator,
	base BaseCurrency,
) []tool.Tool {
	return []tool.Tool{getHelp(screens, pages), openCalculator(calculators, base)}
}
