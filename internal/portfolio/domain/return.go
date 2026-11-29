package domain

import (
	"math"
	"slices"
	"time"
)

// CashFlow is a dated amount seen by the investor: money put in is negative, money taken out and
// the closing value are positive.
type CashFlow struct {
	Date   time.Time
	Amount int64
}

const (
	minRate   = -0.9999
	maxRate   = 1000.0
	solverMax = 200

	// rateSteps divides ln(1 + rate) between minRate and maxRate: steps of 0.008 (RR5).
	rateSteps = 2000
)

// AnnualReturnBP is the internal rate of return of the flows, annualized by days over 365 from
// the first flow, in basis points rounded half to even. ok is false when no money was put in,
// when there are fewer than two flows, when every nonzero flow is dated on one day (RE1), when
// no rate in [-99.99%, 100000%] solves the flows, or when several do (return robustness RR5).
// The solver runs in floating point; the result leaves as an integer (investments design AG2).
func AnnualReturnBP(flows []CashFlow) (bp int, ok bool) {
	if len(flows) < 2 ||
		!slices.ContainsFunc(flows, func(f CashFlow) bool { return f.Amount < 0 }) {
		return 0, false
	}

	sorted := slices.SortedStableFunc(
		slices.Values(flows),
		func(a, b CashFlow) int { return a.Date.Compare(b.Date) },
	)
	if oneDate(sorted) {
		return 0, false
	}

	first := sorted[0].Date
	value := func(rate float64) float64 {
		var sum float64
		for _, f := range sorted {
			years := f.Date.Sub(first).Hours() / 24 / 365
			sum += float64(f.Amount) / math.Pow(1+rate, years)
		}

		return sum
	}

	lo, hi, ok := rateBracket(value)
	if !ok {
		return 0, false
	}

	vlo := value(lo)
	if vlo == 0 {
		return int(math.RoundToEven(lo * 10000)), true
	}

	for range solverMax {
		mid := (lo + hi) / 2

		vm := value(mid)
		if (vm > 0) == (vlo > 0) {
			lo, vlo = mid, vm
		} else {
			hi = mid
		}
	}

	return int(math.RoundToEven((lo + hi) / 2 * 10000)), true
}

// rateBracket returns the one step of ln(1 + rate) whose ends hold a sign change of value, or the
// rate where value is exactly zero; ok is false with no sign change or with two or more (RR5).
func rateBracket(value func(float64) float64) (lo, hi float64, ok bool) {
	from := math.Log1p(minRate)
	step := (math.Log1p(maxRate) - from) / rateSteps

	found := 0
	prev := minRate

	vprev := value(prev)
	if vprev == 0 {
		found, lo, hi = 1, prev, prev
	}

	for i := 1; i <= rateSteps; i++ {
		rate := math.Expm1(from + float64(i)*step)

		v := value(rate)
		switch {
		case v == 0:
			found, lo, hi = found+1, rate, rate
		case vprev != 0 && (v > 0) != (vprev > 0):
			found, lo, hi = found+1, prev, rate
		}

		prev, vprev = rate, v
	}

	return lo, hi, found == 1
}

// oneDate reports whether every nonzero flow is dated on the same day.
func oneDate(flows []CashFlow) bool {
	var date time.Time

	for _, f := range flows {
		if f.Amount == 0 {
			continue
		}

		if !date.IsZero() && !f.Date.Equal(date) {
			return false
		}

		date = f.Date
	}

	return true
}
