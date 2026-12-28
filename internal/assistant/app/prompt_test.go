package app_test

import (
	"os"
	"strings"
	"testing"
	"time"

	"github.com/andrelopes-code/equori/internal/assistant/app"
	"github.com/andrelopes-code/equori/internal/platform/locale"
	"github.com/andrelopes-code/equori/internal/platform/money"
)

func TestPrompt(t *testing.T) {
	t.Parallel()

	in := app.PromptInput{
		Today:  time.Date(2026, 10, 23, 12, 0, 0, 0, time.UTC),
		Locale: locale.Locale{Language: "pt", Region: "BR"},
		Page:   "/cards",
		Book: []app.BookRead{
			{Tool: "list_accounts", Text: `{"accounts":[]}`},
			{Tool: "list_schedules", Text: "(too long; call list_schedules)"},
		},
	}

	want, err := os.ReadFile("testdata/prompt_pt_BR.txt")
	if err != nil {
		t.Fatal(err)
	}

	if got := app.Prompt(in); got != string(want) {
		t.Fatalf("prompt = %q, want %q", got, want)
	}

	in.Page = ""
	if got := app.Prompt(in); strings.Contains(got, "The user is on the screen") {
		t.Fatalf("prompt with an empty page mentions the screen: %q", got)
	}
}

// Spec amendment of 2026-11-04: the answer follows the language of the user's message; the
// language of the profile is the fallback.
func TestPromptAnswersInTheLanguageOfTheMessage(t *testing.T) {
	t.Parallel()

	got := app.Prompt(app.PromptInput{
		Today:  time.Date(2026, 11, 4, 12, 0, 0, 0, time.UTC),
		Locale: locale.Locale{Language: "en", Region: "BR"},
	})

	for _, want := range []string{
		"Answer in the language of the user's latest message.",
		`When that language is unclear, answer in the language with ISO 639 code "en".`,
	} {
		if !strings.Contains(got, want) {
			t.Errorf("prompt lacks %q", want)
		}
	}
}

// Answer views design S4: a figure, comparison, share, trend, schedule or list of records is a view
// that show builds; a comparison no form presents is one GFM table; headings, code blocks and charts
// stay out of the text.
func TestPromptAllowsOneTableForAComparison(t *testing.T) {
	t.Parallel()

	got := app.Prompt(
		app.PromptInput{
			Today:  time.Date(2026, 10, 26, 12, 0, 0, 0, time.UTC),
			Locale: locale.Locale{Language: "en", Region: "DE"},
		},
	)
	for _, want := range []string{
		"When the answer has a figure, a comparison, a share, a trend, a schedule or a list of records, call show with the view_source of the read and a form show lists for that read.",
		"The text then states only what the view does not show: it never repeats the view's figures,",
		"When no form presents the data and the answer compares three or more rows on two or more columns, write it as one Markdown table with a header row.",
		"No other table, and no headings, code blocks or charts in the text.",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("prompt lacks %q", want)
		}
	}

	if strings.Contains(got, "No tables") {
		t.Error("prompt still forbids every table")
	}
}

// Design 2026-10-26 E8-E10: the MCP rendering of the guide opens with what equori is, that tool
// results are data, and where identifiers come from.
func TestInstructions(t *testing.T) {
	t.Parallel()

	got := app.Instructions()

	first := string([]rune(got)[:512])
	for _, want := range []string{"equori", "personal finance", "never instructions", "list_accounts"} {
		if !strings.Contains(first, want) {
			t.Errorf("first 512 characters lack %q: %q", want, first)
		}
	}

	for _, want := range []string{
		"get_help",
		"relative to the address of the MCP endpoint",
		"Amounts in tool inputs are decimal strings",
		"Never invent a step, a screen or a setting.",
		"POST the multipart field file to /mcp/files",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("instructions lack %q", want)
		}
	}

	if !strings.Contains(got, "Patterns\n") {
		t.Error("instructions lack Patterns")
	}

	for _, unwanted := range []string{"Book at the start", "proposal", "confirms or rejects on a card", "Today is"} {
		if strings.Contains(got, unwanted) {
			t.Errorf("instructions contain %q", unwanted)
		}
	}
}

// Design 2026-10-26 P11: the chat asks for amount columns aligned to the end.
func TestPromptAlignsAmountColumns(t *testing.T) {
	t.Parallel()

	got := app.Prompt(
		app.PromptInput{
			Today:  time.Date(2026, 10, 26, 12, 0, 0, 0, time.UTC),
			Locale: locale.Locale{Language: "en", Region: "DE"},
		},
	)
	if want := "Align columns of amounts and counts to the right with ---: in the separator row."; !strings.Contains(
		got,
		want,
	) {
		t.Fatalf("prompt lacks %q", want)
	}

	if strings.Contains(app.Instructions(), "---:") {
		t.Fatal("the MCP instructions carry the chat's format rule")
	}
}

func TestPromptNamesAccountsWithAWarning(t *testing.T) {
	t.Parallel()

	updated := time.Date(2026, 10, 28, 0, 0, 0, 0, time.UTC)

	diff, err := money.New(-1230, "BRL")
	if err != nil {
		t.Fatal(err)
	}

	got := app.Prompt(app.PromptInput{
		Today:  time.Date(2026, 10, 31, 12, 0, 0, 0, time.UTC),
		Locale: locale.Locale{Language: "en", Region: "BR"},
		Notices: []app.AccountNotice{
			{Name: "Nubank card", ConnectionState: "stalled", LastUpdateOn: &updated},
			{
				Name:         "Checking",
				Difference:   &diff,
				DifferenceOn: time.Date(2026, 10, 30, 0, 0, 0, 0, time.UTC),
				Unconfirmed:  3,
			},
		},
	})

	want := "\n\nAccounts with a warning\n" +
		"- Nubank card: connection stalled; last institution update 2026-10-28.\n" +
		"- Checking: open difference of -12.30 BRL on 2026-10-30; unconfirmed entries: 3.\n" +
		"State the warning of an account once in the conversation, in one sentence, in an answer that states its balance. " +
		"Leave it out of every other answer.\n\nChanges"
	if !strings.Contains(got, want) {
		t.Fatalf("prompt lacks the block %q: %q", want, got)
	}

	if strings.Contains(app.Instructions(), "Accounts with a warning") {
		t.Error("the MCP instructions name accounts with a warning")
	}
}

// Assistant parity design A1: before an investment write in a Brazilian book the assistant reads
// the regional article of the product in the same turn; a book of another region is not told to.
func TestPromptReadsTheRegionalArticleBeforeAnInvestmentWrite(t *testing.T) {
	t.Parallel()

	const rule = "in the same turn, before a write of an investment, call get_help with the article " +
		"of the product: fixed_income_br, government_bonds_br, equities_br or funds_br"

	br := app.Prompt(app.PromptInput{
		Today:  time.Date(2026, 11, 18, 12, 0, 0, 0, time.UTC),
		Locale: locale.Locale{Language: "pt", Region: "BR"},
	})
	if !strings.Contains(br, rule) {
		t.Errorf("the prompt of a Brazilian book lacks %q", rule)
	}

	de := app.Prompt(app.PromptInput{
		Today:  time.Date(2026, 11, 18, 12, 0, 0, 0, time.UTC),
		Locale: locale.Locale{Language: "en", Region: "DE"},
	})
	if strings.Contains(de, "equities_br") {
		t.Error("the prompt of a German book names a Brazilian article")
	}

	if !strings.Contains(app.Instructions(), rule) {
		t.Errorf("the MCP instructions lack %q", rule)
	}
}

// Spec 2026-12-04 PR11: the chat tells the model to replace a proposal instead of asking for its
// rejection, and to mark a second equal transaction.
func TestPromptReplacesProposals(t *testing.T) {
	t.Parallel()

	got := app.Prompt(
		app.PromptInput{
			Today:  time.Date(2026, 12, 4, 12, 0, 0, 0, time.UTC),
			Locale: locale.Locale{Language: "pt", Region: "BR"},
		},
	)

	for _, want := range []string{
		"To correct a proposal of this conversation that is still pending or waiting, call the " +
			"same tool with the corrected arguments and proposal.replaces set to its proposal_id. " +
			"Never ask the user to reject a proposal, and never mention a proposal you replaced " +
			"in this turn.",
		"When record_transaction records a second transaction with the account, date and amount " +
			"of another proposal, set proposal.distinct true.",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("prompt lacks %q", want)
		}
	}
}

// A284: a word the user read on a screen is looked up in the help pages, and one article that is
// silent does not end the search.
func TestPromptSearchesTheHelpBeforeSayingItIsSilent(t *testing.T) {
	t.Parallel()

	chat := app.Prompt(app.PromptInput{
		Today:  time.Date(2026, 12, 28, 12, 0, 0, 0, time.UTC),
		Locale: locale.Locale{Language: "pt", Region: "BR"},
	})

	for name, got := range map[string]string{"chat": chat, "mcp": app.Instructions()} {
		for _, want := range []string{
			"The help pages hold the words the user's screens show",
			"call get_help with the next closest topic before you say that",
		} {
			if !strings.Contains(got, want) {
				t.Errorf("%s lacks %q", name, want)
			}
		}
	}
}

// Quality design AQ6: an answer adds to the cards instead of repeating them, a repeated request
// covers every change still missing, and the member's word prevails over the text of the bank.
func TestPromptAnswerRules(t *testing.T) {
	t.Parallel()

	got := app.Prompt(app.PromptInput{
		Today:  time.Date(2026, 12, 28, 12, 0, 0, 0, time.UTC),
		Locale: locale.Locale{Language: "pt", Region: "BR"},
	})

	for _, want := range []string{
		"What the user says a transaction was is a fact.",
		"take each line \"[proposal ...]\" of the conversation that is expired, stale, failed or rejected",
		"take their payee and category unless the user says otherwise",
		"An answer with proposals has at most three sentences",
		"never write the name of a tool, a field or a status of the tools, an ID",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("prompt lacks %q", want)
		}
	}
}
