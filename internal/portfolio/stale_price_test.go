package portfolio_test

import (
	"fmt"
	"net/http"
	"slices"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
)

type stalePriceOut struct {
	Instrument string `json:"instrument"`
	ValuedOn   string `json:"valued_on"`
	PricedOn   string `json:"priced_on"`
}

type staleOut struct {
	StalePrices []stalePriceOut `json:"stale_prices"`
}

// returnPath is the report of the XP tree from 2026-01-01, a format of the account and the end;
// "/series" after "return" and a step make it the series.
const returnPath = "/api/v1/reports/return%s?account_id=%s&value_in=BRL&from=2026-01-01&to=%s"

// RR3: MXRF11 is priced on 2026-01-06 and 2026-02-27 only. The deposit of 2026-02-10 values the
// tree with the price of 2026-01-06, 35 days old; the daily series values 2026-02-26 with it, 51
// days old. The closing price of 2026-02-27 is not old.
func TestReturnListsOldPrices(t *testing.T) {
	t.Parallel()
	f := newFixture(t)
	checking := f.h.Account("Checking", "asset", "checking", nil)
	f.h.Record("2026-01-05", apitest.Posting(checking, -100000), apitest.Posting(f.cash, 100000))
	f.trade(t, "buy", "2026-01-06", 10, "10.00", 0)
	f.datedPrice(t, "MXRF11", "2026-01-06", "10.00")
	f.h.Record("2026-02-10", apitest.Posting(checking, -50000), apitest.Posting(f.cash, 50000))
	f.datedPrice(t, "MXRF11", "2026-02-27", "11.00")
	f.h.Dispatch()

	report := f.staleOf(t, returnPath, "2026-02-27")
	series := f.staleOf(t, returnPath+"&step=day", "2026-02-27")

	wantReport := []stalePriceOut{{"MXRF11", "2026-02-10", "2026-01-06"}}

	wantSeries := []stalePriceOut{{"MXRF11", "2026-02-26", "2026-01-06"}}
	if !slices.Equal(report, wantReport) || !slices.Equal(series, wantSeries) {
		t.Fatalf(
			"stale prices = %+v and %+v, want %+v and %+v",
			report,
			series,
			wantReport,
			wantSeries,
		)
	}
}

// RR3: a tree valued with prices of each day lists no old price.
func TestReturnWithoutOldPrices(t *testing.T) {
	t.Parallel()
	f := newFixture(t)
	checking := f.h.Account("Checking", "asset", "checking", nil)
	f.h.Record("2026-01-05", apitest.Posting(checking, -100000), apitest.Posting(f.cash, 100000))
	f.trade(t, "buy", "2026-01-06", 10, "10.00", 0)
	f.datedPrice(t, "MXRF11", "2026-01-06", "10.00")
	f.datedPrice(t, "MXRF11", "2026-01-09", "10.50")
	f.h.Dispatch()

	got := f.staleOf(t, returnPath, "2026-01-09")
	if got == nil || len(got) != 0 {
		t.Fatalf("stale prices = %#v, want an empty array", got)
	}
}

// staleOf reads the stale prices of the report, or of the daily series when step is set, to to.
func (f fixture) staleOf(t *testing.T, path, to string) []stalePriceOut {
	t.Helper()

	kind := ""
	if path != returnPath {
		kind = "/series"
	}

	r := f.h.Do(http.MethodGet, fmt.Sprintf(path, kind, f.xp, to), nil)
	if r.Status != http.StatusOK {
		t.Fatalf("status %d: %s", r.Status, r.Body)
	}

	var out staleOut
	r.Decode(t, &out)

	return out.StalePrices
}
