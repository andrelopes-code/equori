package marketdata

import (
	"context"
	"fmt"
	"maps"
	"slices"

	"github.com/jackc/pgx/v5"

	"github.com/andrelopes-code/equori/internal/marketdata/domain"
	"github.com/andrelopes-code/equori/internal/marketdata/feed"
	"github.com/andrelopes-code/equori/internal/marketdata/postgres"
	"github.com/andrelopes-code/equori/internal/platform/money"
	platformpg "github.com/andrelopes-code/equori/internal/platform/postgres"
)

// EditInstrument replaces the name, exchange, subtype and issuer of a security, and its type among the
// ReclassifiableTypes; the other fields are immutable (A59, A134, A224). An empty typ keeps the
// stored type. symbols nil keeps the stored symbols; an empty map clears them (plan 2 D19). After
// a change that alters the tax class, or a request that carries typ, the reclassified hook runs.
func (m *Module) EditInstrument(
	ctx context.Context, code, typ, name, exchange, subtype string, symbols map[string]string,
	issuer domain.Issuer,
) (Instrument, error) {
	in, derived, err := m.editInstrument(
		ctx, code, typ, name, exchange, subtype, symbols, issuer,
	)
	if err != nil {
		return Instrument{}, err
	}

	if derived {
		if err := m.reclassified(ctx); err != nil {
			return Instrument{}, fmt.Errorf("rebuild derived rows: %w", err)
		}
	}

	return in, nil
}

// editInstrument stores an edit and reports whether it changed what other modules derive from the
// instrument, so that the caller runs the reclassified hook once.
func (m *Module) editInstrument(
	ctx context.Context, code, typ, name, exchange, subtype string, symbols map[string]string,
	issuer domain.Issuer,
) (Instrument, bool, error) {
	in, old, err := m.editedInstrument(ctx, code, typ, name, exchange, subtype, symbols, issuer)
	if err != nil {
		return Instrument{}, false, err
	}

	if err := m.updateInstrument(ctx, in, symbols != nil); err != nil {
		return Instrument{}, false, err
	}

	if in.Exchange != old.Exchange || (symbols != nil && !maps.Equal(symbols, old.Symbols)) {
		m.requestDefaultHistory(ctx, in)
	}

	derived := typ != "" || in.Subtype != old.Subtype || in.Exchange != old.Exchange

	return in, derived, nil
}

// CheckEditInstrument returns the refusal EditInstrument gives an edit and changes nothing: the
// edit is stored in a transaction that rolls back (ADR 041 R3).
func (m *Module) CheckEditInstrument(
	ctx context.Context, code, typ, name, exchange, subtype string, symbols map[string]string,
	issuer domain.Issuer,
) error {
	in, _, err := m.editedInstrument(ctx, code, typ, name, exchange, subtype, symbols, issuer)
	if err != nil {
		return err
	}

	return platformpg.DryRun(ctx, m.pool, func(tx pgx.Tx) error {
		return writeInstrument(ctx, m.q.WithTx(tx), in, symbols != nil)
	})
}

// editedInstrument returns the instrument an edit of code makes and the one stored, after the
// checks of the edit.
func (m *Module) editedInstrument(
	ctx context.Context, code, typ, name, exchange, subtype string, symbols map[string]string,
	issuer domain.Issuer,
) (Instrument, Instrument, error) {
	in, err := m.Instrument(ctx, code)
	if err != nil {
		return Instrument{}, Instrument{}, err
	}

	if in.Type == domain.TypeCurrency {
		return Instrument{}, Instrument{}, &domain.FieldError{
			Field:   "code",
			Message: "is a currency",
		}
	}

	old := in

	if in.BooksID != 0 && typ != "" && typ != domain.TypeFixedIncome {
		return Instrument{}, Instrument{}, &domain.FieldError{
			Field:   "type",
			Message: "a book's instrument stays fixed_income",
		}
	}

	if in, err = in.Reclassify(typ); err != nil {
		return Instrument{}, Instrument{}, err
	}

	in.Name, in.Exchange, in.Subtype, in.Issuer = name, exchange, subtype, issuer
	if symbols != nil {
		in.Symbols = symbols
	}

	if in, err = in.Validate(); err != nil {
		return Instrument{}, Instrument{}, err
	}

	if err := m.checkSymbolSources(symbols); err != nil {
		return Instrument{}, Instrument{}, err
	}

	return in, old, nil
}

func (m *Module) updateInstrument(ctx context.Context, in Instrument, replaceSymbols bool) error {
	return pgx.BeginFunc(ctx, m.pool, func(tx pgx.Tx) error {
		return writeInstrument(ctx, m.q.WithTx(tx), in, replaceSymbols)
	})
}

// writeInstrument stores the facts of in and, with replaceSymbols, its symbols, on q.
func writeInstrument(
	ctx context.Context,
	q *postgres.Queries,
	in Instrument,
	replaceSymbols bool,
) error {
	n, err := q.UpdateInstrument(ctx, postgres.UpdateInstrumentParams{
		Code: string(
			in.Code,
		),
		InstrumentType: in.Type,
		Name:           in.Name,
		Exchange:       optional(in.Exchange),
		Subtype:        optional(in.Subtype),
		Issuer:         optional(in.Issuer.Name),
		IssuerScheme:   optional(in.Issuer.Scheme),
		IssuerID:       optional(in.Issuer.ID),
	})
	if err != nil {
		return fmt.Errorf("update instrument: %w", err)
	}

	if n == 0 {
		return ErrUnknownInstrument
	}

	if replaceSymbols {
		return storeSymbols(ctx, q, in.Code, in.Symbols)
	}

	return nil
}

// storeSymbols replaces the symbols of code with symbols, inserted in key order.
func storeSymbols(
	ctx context.Context,
	q *postgres.Queries,
	code money.Currency,
	symbols map[string]string,
) error {
	if err := q.DeleteInstrumentSymbols(ctx, string(code)); err != nil {
		return fmt.Errorf("delete instrument symbols: %w", err)
	}

	for _, source := range slices.Sorted(maps.Keys(symbols)) {
		err := q.InsertInstrumentSymbol(ctx, postgres.InsertInstrumentSymbolParams{
			Instrument: string(code), Source: source, Symbol: symbols[source],
		})
		if err != nil {
			return fmt.Errorf("insert instrument symbol: %w", err)
		}
	}

	return nil
}

// checkSymbolSources accepts a key only when a registered source of that ID reads a symbol: a
// price source that overrides its symbol or a fund report source (FR15).
func (m *Module) checkSymbolSources(symbols map[string]string) error {
	for _, key := range slices.Sorted(maps.Keys(symbols)) {
		reads := slices.ContainsFunc(m.feeds.Sources, func(src feed.Source) bool {
			_, ok := src.(feed.SymbolOverride)
			return ok && src.ID() == key
		})
		if !reads && !m.isFundReportSource(key) && !m.isCompanyReportSource(key) {
			return &domain.FieldError{
				Field:   "symbols." + key,
				Message: "is not a source that reads a symbol",
			}
		}
	}

	return nil
}

// symbolsByInstrument returns the symbols of every instrument: instrument code, then source ID.
func (m *Module) symbolsByInstrument(ctx context.Context) (map[string]map[string]string, error) {
	rows, err := m.q.ListInstrumentSymbols(ctx)
	if err != nil {
		return nil, fmt.Errorf("list instrument symbols: %w", err)
	}

	out := make(map[string]map[string]string)

	for _, r := range rows {
		if out[r.Instrument] == nil {
			out[r.Instrument] = make(map[string]string)
		}

		out[r.Instrument][r.Source] = r.Symbol
	}

	return out, nil
}
