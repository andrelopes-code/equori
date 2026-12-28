// Package problem writes RFC 9457 problem details responses (ADR 004).
package problem

import (
	"encoding/json/v2"
	"errors"
	"net/http"
	"time"

	"github.com/andrelopes-code/equori/internal/platform/money"
)

const ContentType = "application/problem+json"

type Details struct {
	Type      string       `json:"type"`
	Title     string       `json:"title"`
	Status    int          `json:"status"`
	Detail    string       `json:"detail,omitempty"`
	Code      string       `json:"code"`
	RequestID string       `json:"request_id,omitempty"`
	Errors    []FieldError `json:"errors,omitempty"`
	RetryAt   *time.Time   `json:"retry_at,omitempty"`
	// ProviderMessage is what the language model provider said when it refused a request.
	ProviderMessage string `json:"provider_message,omitempty"`
	// ArchiveVersion and InstanceVersion name the versions of archive_too_new (ADR 021).
	ArchiveVersion  *int `json:"archive_version,omitempty"`
	InstanceVersion *int `json:"instance_version,omitempty"`
	// MissingPrice names the price that price_missing lacks.
	MissingPrice *MissingPrice `json:"missing_price,omitempty"`
	// BeforeOpening holds the dates of lines_before_opening (A263).
	BeforeOpening *BeforeOpening `json:"before_opening,omitempty"`
}

type BeforeOpening struct {
	OpenedOn    string `json:"opened_on"`
	FirstLineOn string `json:"first_line_on"`
}

type MissingPrice struct {
	Instrument      string `json:"instrument"`
	QuoteInstrument string `json:"quote_instrument"`
	Date            string `json:"date"`
}

type FieldError struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

func (f FieldError) String() string { return f.Field + ": " + f.Message }

func New(status int, code, detail string) Details {
	return Details{
		Type:   "about:blank",
		Title:  http.StatusText(status),
		Status: status,
		Detail: detail,
		Code:   code,
	}
}

// WithRetryAt sets the instant after which the request can succeed.
func WithRetryAt(d Details, at time.Time) Details {
	d.RetryAt = &at
	return d
}

// WithProviderMessage sets what the language model provider said about a refused request.
func WithProviderMessage(d Details, message string) Details {
	d.ProviderMessage = message
	return d
}

// WithMissingPrice names the price of the first conversion err could not make, when err holds one.
func WithMissingPrice(d Details, err error) Details {
	if mp, ok := errors.AsType[*money.MissingPrice](err); ok {
		d.MissingPrice = &MissingPrice{
			Instrument:      string(mp.Instrument),
			QuoteInstrument: string(mp.Quote),
			Date:            mp.Date.Format(time.DateOnly),
		}
	}

	return d
}

// Transport maps errors raised while reading the request, before any module logic runs.
func Transport(err error) (Details, bool) {
	if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
		return New(
			http.StatusRequestEntityTooLarge,
			"request_too_large",
			"request body is too large",
		), true
	}

	return Details{}, false
}

func Write(w http.ResponseWriter, d Details) {
	w.Header().Set("Content-Type", ContentType)
	w.WriteHeader(d.Status)
	_ = json.MarshalWrite(w, d)
}
