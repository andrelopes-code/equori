package toolapi_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/assistant/guide"
)

type helpPagesOut struct {
	HelpPages []struct {
		Path string `json:"path"`
		Text string `json:"text"`
	} `json:"help_pages"`
}

// A question about a label of the statement screen is answered from the help page that defines it,
// in the words the member's screen shows (A282).
func TestGetHelpReturnsHelpPagesInTheMembersLanguage(t *testing.T) {
	t.Parallel()

	for _, tt := range []struct {
		profile apitest.Profile
		want    string
	}{
		{apitest.Brazil(), "**Fatura provisória** foi feita nos últimos dias antes do fechamento"},
		{apitest.Neutral(), "**Provisional statement** was made in the last days before closing"},
	} {
		t.Run(tt.profile.Name, func(t *testing.T) {
			t.Parallel()
			h := apitest.New(t, apitest.As(tt.profile))

			out := helpPagesOf(t, h, "credit_cards_and_statements")

			if len(out.HelpPages) == 0 || out.HelpPages[0].Path != "/help/statement" {
				t.Fatalf("help pages = %+v, want /help/statement first", out.HelpPages)
			}

			if text := out.HelpPages[0].Text; !strings.Contains(text, tt.want) {
				t.Errorf("page lacks %q: %s", tt.want, text)
			}
		})
	}
}

// Every topic, with its help pages and the passages of the region, fits the result of a tool call.
func TestGetHelpFitsEveryTopic(t *testing.T) {
	t.Parallel()

	for _, profile := range []apitest.Profile{apitest.Brazil(), apitest.Neutral()} {
		t.Run(profile.Name, func(t *testing.T) {
			t.Parallel()
			h := apitest.New(t, apitest.As(profile))

			for _, topic := range guide.Topics() {
				helpPagesOf(t, h, topic)
			}
		})
	}
}

func helpPagesOf(t *testing.T, h *apitest.Harness, topic string) helpPagesOut {
	t.Helper()

	r := h.Tool("get_help", map[string]string{"topic": topic})
	if r.IsError {
		t.Fatalf("get_help %s = %s", topic, r.Content)
	}

	var out helpPagesOut
	if err := json.Unmarshal(r.Content, &out); err != nil {
		t.Fatal(err)
	}

	return out
}
