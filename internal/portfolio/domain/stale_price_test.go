package domain

import (
	"slices"
	"testing"

	"github.com/andrelopes-code/equori/internal/platform/money"
)

func TestWorstStale(t *testing.T) {
	t.Parallel()

	item := func(code, valued, priced string) StalePrice {
		return StalePrice{
			Instrument: money.Currency(code),
			ValuedOn:   day(valued),
			PricedOn:   day(priced),
		}
	}

	tests := []struct {
		name  string
		items []StalePrice
		want  []StalePrice
	}{
		{"none", nil, nil},
		{
			"a price of 7 days is not old",
			[]StalePrice{item("PETR4", "2026-03-09", "2026-03-02")},
			nil,
		},
		{
			"a price of 8 days is old",
			[]StalePrice{item("PETR4", "2026-03-10", "2026-03-02")},
			[]StalePrice{item("PETR4", "2026-03-10", "2026-03-02")},
		},
		{
			"the largest gap of an instrument, instruments by code",
			[]StalePrice{
				item("XPML11", "2026-03-31", "2026-03-01"),
				item("HGLG11", "2026-02-28", "2026-02-10"),
				item("XPML11", "2026-04-30", "2026-03-01"),
				item("HGLG11", "2026-03-31", "2026-03-30"),
			},
			[]StalePrice{
				item("HGLG11", "2026-02-28", "2026-02-10"),
				item("XPML11", "2026-04-30", "2026-03-01"),
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := WorstStale(tt.items)

			if !slices.Equal(got, tt.want) {
				t.Fatalf("WorstStale = %+v, want %+v", got, tt.want)
			}
		})
	}
}
