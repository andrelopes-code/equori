package anthropic

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/andrelopes-code/equori/internal/platform/llm"
)

// statusError classifies a non-200 response for the Router (ADR 019). The body reaches only
// llm.RefusalError.Message, never the error text: it may echo the request. Status 402 is
// billing_error. Status 529 (overloaded) is transient with the other 5xx.
func statusError(what string, status int, header http.Header, body []byte) error {
	prefix := fmt.Sprintf("anthropic %s: status %d", what, status)
	switch {
	case status == http.StatusTooManyRequests:
		return fmt.Errorf("%s: %w", prefix, &llm.QuotaError{RetryAfter: retryAfter(header)})
	case llm.IsRefusalStatus(status):
		errType, message := llm.ParseErrorBody(body)

		return fmt.Errorf("anthropic %s: %w", what, llm.NewRefusalError(status, errType, message))
	case status >= 500:
		return fmt.Errorf("%s: %w", prefix, llm.ErrTransient)
	default:
		return fmt.Errorf("%s", prefix)
	}
}

// retryAfter reads Retry-After in seconds; 0 when absent or in HTTP-date form.
func retryAfter(h http.Header) time.Duration {
	s, err := strconv.Atoi(h.Get("Retry-After"))
	if err != nil || s <= 0 {
		return 0
	}

	return time.Duration(s) * time.Second
}
