// Package toolapi declares the marketdata module's tools for language models (ADR 012).
package toolapi

import (
	"context"
	"slices"
	"time"

	"github.com/andrelopes-code/equori/internal/marketdata/domain"
	"github.com/andrelopes-code/equori/internal/platform/money"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// Service is the part of the module the tools use.
type Service interface {
	ImportPrices(ctx context.Context, booksID int64, content []byte) (int, error)
	CheckPriceFile(ctx context.Context, booksID int64, content []byte) ([]domain.Price, error)
	Instrument(ctx context.Context, code string) (domain.Instrument, error)
	ListInstruments(ctx context.Context, typ string) ([]domain.Instrument, error)
	DefineInstrument(ctx context.Context, in domain.Instrument) (domain.Instrument, error)
	EditInstrument(
		ctx context.Context, code, typ, name, exchange, subtype string, symbols map[string]string,
		issuer domain.Issuer,
	) (domain.Instrument, error)
	DeleteInstrument(ctx context.Context, code string) error
	// CheckDeleteInstrument and CheckTerms return the refusal of the call and change nothing
	// (ADR 041 R3).
	CheckDeleteInstrument(ctx context.Context, code string) error
	CheckRequestHistory(ctx context.Context, code string, from time.Time) error
	CheckEditInstrument(
		ctx context.Context, code, typ, name, exchange, subtype string, symbols map[string]string,
		issuer domain.Issuer,
	) error
	CheckTerms(ctx context.Context, code string, t domain.Terms) error
	HideInstrument(ctx context.Context, booksID int64, code string) error
	ShowInstrument(ctx context.Context, booksID int64, code string) error
	RecordPrices(ctx context.Context, booksID int64, ps []domain.Price) error
	ListPrices(
		ctx context.Context,
		instrument, quote money.Currency,
		from, to time.Time,
	) ([]domain.Price, error)
	Terms(ctx context.Context, code string) (domain.Terms, error)
	PutTerms(ctx context.Context, code string, t domain.Terms) (domain.Terms, error)
	BusinessDayIndexes() domain.BusinessDayIndexes
	Indexes(ctx context.Context) ([]domain.IndexSummary, error)
	IndexRates(ctx context.Context, id string, from, to time.Time) ([]domain.IndexRate, error)
	Expectations(ctx context.Context, id string) (domain.IndexExpectations, error)
	Curves(ctx context.Context) ([]domain.Curve, error)
	Sentiment(ctx context.Context, id string) (domain.SentimentIndex, error)
	FundReports(ctx context.Context, code string) (domain.FundReportList, error)
	CompanyReports(ctx context.Context, code string) ([]domain.CompanyReport, error)
	CurrentCompanyFigures(ctx context.Context, code string) ([]domain.CompanyFigureSet, error)
	RequestHistory(ctx context.Context, code string, from time.Time) error
	Coverage(ctx context.Context, in domain.Instrument) (domain.Coverage, error)
	SearchCatalog(ctx context.Context, query string) (domain.CatalogResult, error)
	ProbeQuote(ctx context.Context, in domain.Instrument) (domain.ProbeResult, error)
	InstitutionIndicators(
		ctx context.Context, scheme, identifier string,
	) (domain.InstitutionIndicators, error)
	RecordInstrumentPrices(
		ctx context.Context,
		code string,
		quote money.Currency,
		points []domain.PricePoint,
		dryRun bool,
	) (domain.PriceCounts, error)
}

// Holiday is a non-business day of a calendar.
type Holiday struct {
	Date         time.Time
	Name, Source string
}

// Calendar is a business-day calendar and its weekend days.
type Calendar struct {
	ID      string
	Weekend []string
}

// Calendars lists the calendars and gives the holidays of one in a year.
type Calendars struct {
	List     func() []Calendar
	Holidays func(ctx context.Context, calendar string, year int) ([]Holiday, error)
}

func Tools(svc Service, cals Calendars, files ConversationFile) []tool.Tool {
	return []tool.Tool{
		importPriceFile(svc, files),
		setPaymentSchedule(svc),
		setRateSteps(svc),
		getMarketData(svc, cals),
		tool.WithUndo(manageInstrument(svc), undoInstrument),
		probeQuote(svc),
		getInstitutionIndicators(svc),
		recordPriceSeries(svc),
	}
}

// field is an optional input and whether the call gave it.
type field struct {
	name  string
	given bool
}

// required reports a field the view or action needs, and rejects one it does not use.
func required(name string, fields []field, needed ...string) error {
	for _, f := range fields {
		switch {
		case slices.Contains(needed, f.name) && !f.given:
			return tool.InvalidArgument(f.name, "is required for "+name)
		case !slices.Contains(needed, f.name) && f.given:
			return tool.InvalidArgument(f.name, "is not used by "+name)
		}
	}

	return nil
}
