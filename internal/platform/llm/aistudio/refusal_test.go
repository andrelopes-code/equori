package aistudio_test

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"github.com/andrelopes-code/equori/internal/platform/llm"
	"github.com/andrelopes-code/equori/internal/platform/llm/aistudio"
)

func TestGenerateKeepsTheRefusal(t *testing.T) {
	t.Parallel()

	const message = "Your credit balance is too low."

	tests := []struct {
		name   string
		status int
		want   error
	}{
		{"bad request", 400, llm.ErrInvalidRequest},
		{"bad key", 401, llm.ErrUnauthorized},
		{"payment required", 402, llm.ErrInvalidRequest},
		{"forbidden", 403, llm.ErrUnauthorized},
		{"unknown model", 404, llm.ErrInvalidRequest},
		{"too large", 413, llm.ErrInvalidRequest},
		{"unprocessable", 422, llm.ErrInvalidRequest},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			srv := serveRefusal(
				t,
				tt.status,
				`{"error":{"code":400,"status":"INVALID_ARGUMENT","message":"  `+message+`\n"}}`,
			)

			err := generate(context.Background(), aistudio.New(srv.URL, "k", srv.Client()))

			var refusal *llm.RefusalError
			if !errors.As(err, &refusal) || !errors.Is(err, tt.want) {
				t.Fatalf("err = %v, want RefusalError wrapping %v", err, tt.want)
			}

			if refusal.Status != tt.status || refusal.Type != "INVALID_ARGUMENT" ||
				refusal.Message != message {
				t.Fatalf("refusal = %+v", refusal)
			}

			text := err.Error()
			if strings.Contains(text, message) ||
				!strings.Contains(text, "status "+strconv.Itoa(tt.status)) ||
				!strings.Contains(text, "INVALID_ARGUMENT") {
				t.Fatalf("err = %q, want status and type without the message", text)
			}
		})
	}
}

func TestGenerateCutsTheMessageOfTheRefusal(t *testing.T) {
	t.Parallel()

	long := strings.Repeat("é", 400)
	srv := serveRefusal(t, 400, `{"error":{"status":"INVALID_ARGUMENT","message":"`+long+`"}}`)

	err := generate(context.Background(), aistudio.New(srv.URL, "k", srv.Client()))

	var refusal *llm.RefusalError
	if !errors.As(err, &refusal) {
		t.Fatalf("err = %v, want RefusalError", err)
	}

	if want := strings.Repeat("é", 300); refusal.Message != want {
		t.Fatalf("message = %d runes, want 300", len([]rune(refusal.Message)))
	}
}

func TestGenerateRefusalWithABodyThatIsNotJSON(t *testing.T) {
	t.Parallel()

	srv := serveRefusal(t, 400, "<html>bad gateway</html>")

	err := generate(context.Background(), aistudio.New(srv.URL, "k", srv.Client()))

	var refusal *llm.RefusalError
	if !errors.As(err, &refusal) || !errors.Is(err, llm.ErrInvalidRequest) {
		t.Fatalf("err = %v, want RefusalError wrapping ErrInvalidRequest", err)
	}

	if refusal.Message != "" || refusal.Type != "" || refusal.Status != 400 {
		t.Fatalf("refusal = %+v, want status 400 only", refusal)
	}
}

func TestGenerateLeavesQuotaAndTransientErrorsAlone(t *testing.T) {
	t.Parallel()

	const message = "Your credit balance is too low."

	for status, want := range map[int]error{429: llm.ErrQuota, 500: llm.ErrTransient} {
		srv := serveRefusal(
			t,
			status,
			`{"error":{"code":400,"status":"INVALID_ARGUMENT","message":"  `+message+`\n"}}`,
		)

		err := generate(context.Background(), aistudio.New(srv.URL, "k", srv.Client()))
		if _, ok := errors.AsType[*llm.RefusalError](err); ok || !errors.Is(err, want) {
			t.Fatalf("status %d: err = %v, want %v and no RefusalError", status, err, want)
		}
	}
}

func serveRefusal(t *testing.T, status int, body string) *httptest.Server {
	t.Helper()

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(status)
		_, _ = io.WriteString(w, body)
	}))
	t.Cleanup(srv.Close)

	return srv
}
