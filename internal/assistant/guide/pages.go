package guide

import (
	"errors"
	"fmt"
	"io/fs"
	"regexp"
	"strings"

	"github.com/andrelopes-code/equori/internal/platform/locale"
)

// fallbackLanguage is the language of the pages when the member's language has none.
const fallbackLanguage = "en"

// helpPages names, per topic, the pages of the help screen get_help returns with the article, the
// page that defines the words of the topic's screens first (A282).
var helpPages = map[string][]string{
	"getting_started": {
		"glossary",
		"first-month",
		"installation",
		"troubleshooting",
	},
	"accounts_and_categories": {"how-money-is-recorded"},
	"transactions_and_postings": {
		"record-transaction",
		"correct-transaction",
		"how-money-is-recorded",
	},
	"capture":                             {"text-capture"},
	"credit_cards_and_statements":         {"statement", "pay-statement"},
	"installments":                        {"installments"},
	"refunds_reimbursements_and_disputes": {"reimbursement"},
	"transfers":                           {"record-transaction"},
	"imports_and_bank_connections": {
		"import-statement",
		"bank-connections",
		"connect-bank",
		"troubleshooting",
	},
	"categorization_rules_and_payees": {"category-rule"},
	"reconciliation":                  {"check-balance"},
	"schedules_and_occurrences":       {"schedule"},
	"budgets":                         {"create-budget", "budget-plan"},
	"investments":                     {"portfolio", "buy-investment"},
	"investment_operations":           {"buy-investment"},
	"contribution_plan":               {"contribution-plan"},
	"settings_language_and_region":    {"troubleshooting"},
}

// figure matches a line that draws a figure or a video of the help screen.
var figure = regexp.MustCompile(`(?m)^[ \t]*!\[.*\n?`)

// Page is a page of the help screen, in the words that screen shows.
type Page struct {
	Path string `json:"path"`
	Text string `json:"text" jsonschema:"Markdown text in the language of the user's screens"`
}

// Pages returns the help pages of a topic in the language of l, each followed by the passage of
// its region when there is one, as the help screen shows them.
func Pages(files fs.FS, topic string, l locale.Locale) ([]Page, error) {
	pages := make([]Page, 0, len(helpPages[topic]))

	for _, id := range helpPages[topic] {
		language := l.Language

		text, err := fs.ReadFile(files, language+"/"+id+".md")
		if errors.Is(err, fs.ErrNotExist) {
			language = fallbackLanguage
			text, err = fs.ReadFile(files, language+"/"+id+".md")
		}

		if err != nil {
			return nil, fmt.Errorf("read help page %s: %w", id, err)
		}

		passage, err := fs.ReadFile(files, "regions/"+l.Region+"/"+language+"/"+id+".md")
		if err != nil && !errors.Is(err, fs.ErrNotExist) {
			return nil, fmt.Errorf("read help passage %s of %s: %w", id, l.Region, err)
		}

		body := figure.ReplaceAllString(string(text)+"\n"+string(passage), "")
		pages = append(pages, Page{Path: "/help/" + id, Text: strings.TrimSpace(body)})
	}

	return pages, nil
}
