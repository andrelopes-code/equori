package guide_test

import (
	"io/fs"
	"slices"
	"strings"
	"testing"

	"github.com/andrelopes-code/equori/internal/assistant/guide"
	"github.com/andrelopes-code/equori/internal/platform/locale"
	"github.com/andrelopes-code/equori/web"
)

// A help page no topic returns is a definition the assistant says it does not have (A282).
func TestEveryHelpPageBelongsToATopic(t *testing.T) {
	t.Parallel()

	files, err := fs.Glob(web.HelpPages(), "en/*.md")
	if err != nil || len(files) == 0 {
		t.Fatalf("help pages = %v, %v", files, err)
	}

	served := map[string]bool{}

	for _, topic := range guide.Topics() {
		pages := pagesOf(t, topic, locale.Locale{Language: "en", Region: "NZ"})
		for _, p := range pages {
			served[p.Path] = true
		}
	}

	for _, f := range files {
		id := strings.TrimSuffix(strings.TrimPrefix(f, "en/"), ".md")
		if !served["/help/"+id] {
			t.Errorf("no topic returns the help page %s: add it to helpPages", id)
		}
	}
}

func TestPages(t *testing.T) {
	t.Parallel()

	const passage = "Open Finance"

	for _, tt := range []struct {
		name          string
		locale        locale.Locale
		title         string
		regionPassage bool
	}{
		{"language and region", locale.Locale{Language: "pt", Region: "BR"}, "# Conexões", true},
		{"region without a passage", locale.Locale{Language: "pt", Region: "NZ"}, "# Conexões", false},
		{"language without pages", locale.Locale{Language: "de", Region: "DE"}, "# Bank", false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			pages := pagesOf(t, "imports_and_bank_connections", tt.locale)

			i := slices.IndexFunc(pages, func(p guide.Page) bool {
				return p.Path == "/help/bank-connections"
			})
			if i < 0 {
				t.Fatalf("pages = %+v, want /help/bank-connections", pages)
			}

			if !strings.HasPrefix(pages[i].Text, tt.title) {
				t.Errorf("page opens with %.40q, want %q", pages[i].Text, tt.title)
			}

			if got := strings.Contains(pages[i].Text, passage); got != tt.regionPassage {
				t.Errorf("page holds %q = %v, want %v", passage, got, tt.regionPassage)
			}
		})
	}
}

// A figure is a file of the help screen; the chat has no way to draw it.
func TestPagesLeaveOutFigures(t *testing.T) {
	t.Parallel()

	for _, topic := range guide.Topics() {
		for _, p := range pagesOf(t, topic, locale.Locale{Language: "pt", Region: "BR"}) {
			if strings.Contains(p.Text, "![") {
				t.Errorf("topic %s: page %s holds a figure", topic, p.Path)
			}
		}
	}
}

func pagesOf(t *testing.T, topic string, l locale.Locale) []guide.Page {
	t.Helper()

	pages, err := guide.Pages(web.HelpPages(), topic, l)
	if err != nil {
		t.Fatal(err)
	}

	return pages
}
