package planning_test

import (
	"net/http"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
)

// S801: the month of today is open. Its targets split the larger of the income received and the
// reference of the plan; only a ceiling passed misses its target before the month closes
// (income buckets A233, amended on 2026-12-02).
func TestS801OpenMonth(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-12-01")
	food := f.h.Account("Food", "expense", "", nil)
	fun := f.h.Account("Fun", "expense", "", nil)
	cashback := f.h.Account("Cashback", "income", "", nil)
	f.salarySchedule()
	f.h.Record(
		"2026-11-05",
		apitest.Posting(f.checking, 400000),
		apitest.Posting(cashback, -400000),
	)
	f.pay("2026-11-10", 300000, fun, "")
	f.h.Record(
		"2026-12-01",
		apitest.Posting(f.checking, 1000),
		apitest.Posting(cashback, -1000),
	)
	f.pay("2026-12-01", 2000, food, "")
	f.pay("2026-12-01", 160000, fun, "")
	f.saveBucketsFrom(
		"2026-11",
		bucket("Needs", 5000, false, food),
		bucket("Fun", 3000, false, fun),
		bucket("Freedom", 2000, true),
	)

	var history struct {
		Months []struct {
			Month    string `json:"month"`
			Received money  `json:"received"`
			Base     *money `json:"base"`
			Open     *bool  `json:"open"`
		} `json:"months"`
	}
	f.h.MustDo(
		http.MethodGet,
		bucketsPath+"/history?month=2026-12",
		nil,
		http.StatusOK,
		&history,
	)

	november, december := history.Months[4], history.Months[5]
	if november.Base == nil || november.Base.Amount != 400000 ||
		november.Open == nil || *november.Open {
		t.Errorf("november = %+v, want base 400000, not open", november)
	}

	if december.Received.Amount != 1000 || december.Base == nil ||
		december.Base.Amount != 500000 ||
		december.Open == nil || !*december.Open {
		t.Errorf("december = %+v, want received 1000, base 500000, open", december)
	}

	var out struct {
		Split []struct {
			Month   string `json:"month"`
			Open    bool   `json:"open"`
			Buckets []struct {
				Name   string     `json:"name"`
				Target toolAmount `json:"target"`
				Kept   *bool      `json:"kept"`
			} `json:"buckets"`
		} `json:"split"`
	}
	toolOutput(
		t,
		f.h,
		"get_budgets_and_goals",
		map[string]any{"month": "2026-12", "kind": "split"},
		&out,
	)

	nov, dec := out.Split[4], out.Split[5]
	if nov.Open || nov.Buckets[1].Kept == nil || *nov.Buckets[1].Kept {
		t.Errorf("november split = %+v, want closed with Fun missed", nov)
	}

	// Freedom has a minimum the month can still reach: no verdict (budget corrections BC9).
	needs, funny, freedom := dec.Buckets[0], dec.Buckets[1], dec.Buckets[2]
	if !dec.Open || needs.Target.Amount != "2500.00" || needs.Kept == nil || !*needs.Kept ||
		funny.Target.Amount != "1500.00" || funny.Kept == nil || *funny.Kept ||
		freedom.Kept != nil {
		t.Errorf("december split = %+v, want open: Needs kept, Fun missed, Freedom open", dec)
	}
}

// S811: a month after today is open as well. Income recorded ahead, such as a vacation advance
// moved to the month it pays, is only part of what that month receives (income buckets A233,
// amended on 2026-12-27).
func TestS811MonthAheadIsOpen(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-12-27")
	food := f.h.Account("Food", "expense", "", nil)
	cashback := f.h.Account("Cashback", "income", "", nil)
	f.salarySchedule()
	f.h.Record(
		"2027-01-01",
		apitest.Posting(f.checking, 144000),
		apitest.Posting(cashback, -144000),
	)
	f.saveBucketsFrom(
		"2026-12",
		bucket("Needs", 8000, false, food),
		bucket("Freedom", 2000, true),
	)

	var history struct {
		Months []struct {
			Month    string `json:"month"`
			Received money  `json:"received"`
			Base     money  `json:"base"`
			Open     bool   `json:"open"`
		} `json:"months"`
	}
	f.h.MustDo(
		http.MethodGet,
		bucketsPath+"/history?month=2027-01",
		nil,
		http.StatusOK,
		&history,
	)

	january := history.Months[5]
	if january.Month != "2027-01" || january.Received.Amount != 144000 ||
		january.Base.Amount != 500000 || !january.Open {
		t.Errorf("january = %+v, want received 144000, base 500000, open", january)
	}

	var out struct {
		Split []struct {
			Open    bool `json:"open"`
			Buckets []struct {
				Target toolAmount `json:"target"`
				Kept   *bool      `json:"kept"`
			} `json:"buckets"`
		} `json:"split"`
	}
	toolOutput(
		t,
		f.h,
		"get_budgets_and_goals",
		map[string]any{"month": "2027-01", "kind": "split"},
		&out,
	)

	jan := out.Split[5]
	if !jan.Open || jan.Buckets[0].Target.Amount != "4000.00" ||
		jan.Buckets[1].Target.Amount != "1000.00" || jan.Buckets[1].Kept != nil {
		t.Errorf("january split = %+v, want open, targets of 5000.00, Freedom not missed", jan)
	}
}
