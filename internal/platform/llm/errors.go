package llm

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
)

const (
	maxRefusalMessage = 300
	maxRefusalType    = 64
)

var (
	ErrQuota           = errors.New("quota exhausted")
	ErrTransient       = errors.New("transient provider failure")
	ErrInvalidRequest  = errors.New("invalid request")
	ErrUnauthorized    = errors.New("provider rejected the credentials")
	ErrUnavailable     = errors.New("no provider of the chain is configured")
	ErrExhausted       = errors.New("every target of the chain is cooling down")
	ErrMalformedOutput = errors.New("answer is not valid JSON")
	ErrTooManySteps    = errors.New("tool loop exceeded its step limit")
	// ErrFileUnsupported: the adapter sends no file of this media type; it fails before the call.
	ErrFileUnsupported = errors.New("the provider does not read files of this media type")
)

// QuotaError reports a rate limit. RetryAfter is 0 when the provider gives no delay.
type QuotaError struct {
	RetryAfter time.Duration
}

func (e *QuotaError) Error() string {
	if e.RetryAfter == 0 {
		return ErrQuota.Error()
	}

	return fmt.Sprintf("%s, retry after %s", ErrQuota, e.RetryAfter)
}

func (e *QuotaError) Is(target error) bool { return target == ErrQuota }

// ExhaustedError is returned at once when no target can be called; RetryAt is the earliest
// instant one becomes available. Transient is true when only transient failures cool the targets down.
type ExhaustedError struct {
	RetryAt   time.Time
	Transient bool
}

func (e *ExhaustedError) Error() string {
	return fmt.Sprintf("%s until %s", ErrExhausted, e.RetryAt.Format(time.RFC3339))
}

func (e *ExhaustedError) Is(target error) bool { return target == ErrExhausted }

// RefusalError carries what the provider said when it refused the request. Err is the sentinel
// the Router classifies by. Error leaves Message out: errors are logged and the message may
// repeat the request.
type RefusalError struct {
	Status  int
	Type    string
	Message string
	Err     error
}

// NewRefusalError returns the refusal of a status for which IsRefusalStatus is true. Message is
// trimmed and cut to 300 runes.
func NewRefusalError(status int, errType, message string) *RefusalError {
	sentinel := ErrInvalidRequest
	if status == http.StatusUnauthorized || status == http.StatusForbidden {
		sentinel = ErrUnauthorized
	}

	return &RefusalError{
		Status:  status,
		Type:    cut(strings.TrimSpace(errType), maxRefusalType),
		Message: cut(strings.TrimSpace(message), maxRefusalMessage),
		Err:     sentinel,
	}
}

func (e *RefusalError) Error() string {
	s := fmt.Sprintf("status %d", e.Status)
	if e.Type != "" {
		s += ", type " + e.Type
	}

	return s + ": " + e.Err.Error()
}

func (e *RefusalError) Unwrap() error { return e.Err }

// IsRefusalStatus reports whether the provider refused the request itself: a bad request, a
// missing credit (402), a bad key, an unknown model or a request over its limits.
func IsRefusalStatus(status int) bool {
	switch status {
	case http.StatusBadRequest,
		http.StatusUnauthorized,
		http.StatusPaymentRequired,
		http.StatusForbidden,
		http.StatusNotFound,
		http.StatusRequestEntityTooLarge,
		http.StatusUnprocessableEntity:
		return true
	}

	return false
}

// ParseErrorBody reads {"error": {"type", "message"}}, the body of Anthropic and of OpenAI.
// A body of another shape gives empty strings.
func ParseErrorBody(body []byte) (errType, message string) {
	var e struct {
		Error struct {
			Type    string `json:"type"`
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal(body, &e); err != nil {
		return "", ""
	}

	return e.Error.Type, e.Error.Message
}

func cut(s string, runes int) string {
	r := []rune(s)
	if len(r) <= runes {
		return s
	}

	return string(r[:runes])
}
