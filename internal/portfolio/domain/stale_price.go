package domain

import (
	"cmp"
	"slices"
	"time"

	"github.com/andrelopes-code/equori/internal/platform/money"
)

// StalePriceDays is the age above which a price is old at the day it values (return robustness
// RR3): a daily quote is at most 5 days old across a weekend and a holiday.
const StalePriceDays = 7

// StalePrice is a price of an instrument dated PricedOn that a return used to value ValuedOn.
type StalePrice struct {
	Instrument         money.Currency
	ValuedOn, PricedOn time.Time
}

// WorstStale keeps the items whose price is more than StalePriceDays older than the day it
// valued, one per instrument, the largest gap, ordered by instrument code (RR3).
func WorstStale(items []StalePrice) []StalePrice {
	worst := map[money.Currency]StalePrice{}

	for _, it := range items {
		gap := it.gap()
		if gap <= StalePriceDays*24*time.Hour {
			continue
		}

		if w, found := worst[it.Instrument]; !found || gap > w.gap() {
			worst[it.Instrument] = it
		}
	}

	if len(worst) == 0 {
		return nil
	}

	out := make([]StalePrice, 0, len(worst))
	for _, w := range worst {
		out = append(out, w)
	}

	slices.SortFunc(
		out,
		func(a, b StalePrice) int { return cmp.Compare(a.Instrument, b.Instrument) },
	)

	return out
}

func (s StalePrice) gap() time.Duration { return s.ValuedOn.Sub(s.PricedOn) }
