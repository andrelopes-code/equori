package llm_test

import (
	"errors"
	"testing"

	"github.com/andrelopes-code/equori/internal/platform/llm"
)

func TestRefusalErrorKeepsTheMessageOutOfTheText(t *testing.T) {
	t.Parallel()

	err := llm.NewRefusalError(402, "billing_error", "  secret prompt  ")

	if err.Message != "secret prompt" || !errors.Is(err, llm.ErrInvalidRequest) {
		t.Fatalf("err = %+v", err)
	}

	if got, want := err.Error(), "status 402, type billing_error: invalid request"; got != want {
		t.Fatalf("Error() = %q, want %q", got, want)
	}
}

func TestParseErrorBody(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name        string
		body        string
		wantType    string
		wantMessage string
	}{
		{
			"anthropic",
			`{"type":"error","error":{"type":"billing_error","message":"m"}}`,
			"billing_error",
			"m",
		},
		{
			"openai",
			`{"error":{"type":"invalid_request_error","message":"m","code":"x"}}`,
			"invalid_request_error",
			"m",
		},
		{"error as a string", `{"error":"m"}`, "", ""},
		{"not json", `<html></html>`, "", ""},
		{"empty", ``, "", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			gotType, gotMessage := llm.ParseErrorBody([]byte(tt.body))
			if gotType != tt.wantType || gotMessage != tt.wantMessage {
				t.Fatalf("got %q, %q", gotType, gotMessage)
			}
		})
	}
}

func TestIsRefusalStatus(t *testing.T) {
	t.Parallel()

	for status, want := range map[int]bool{
		400: true, 401: true, 402: true, 403: true, 404: true, 413: true, 422: true,
		200: false, 429: false, 500: false, 529: false,
	} {
		if got := llm.IsRefusalStatus(status); got != want {
			t.Errorf("IsRefusalStatus(%d) = %v, want %v", status, got, want)
		}
	}
}
