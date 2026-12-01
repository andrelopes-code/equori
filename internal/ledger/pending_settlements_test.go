package ledger_test

import (
	"net/http"
	"slices"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// A275 PS2: unsettled_on keeps the transactions booked by a date whose posting settles after it.
func TestListTransactionsUnsettledOn(t *testing.T) {
	t.Parallel()

	h := apitest.New(t)
	checking := h.Account("Checking", "asset", "checking", nil)
	savings := h.Account("Savings", "asset", "savings", nil)
	food := h.Account("Food", "expense", "", nil)
	h.Record("2026-10-10", apitest.Posting(checking, -1000), apitest.Posting(food, 1000))
	late := h.Record(
		"2026-10-11",
		settling(checking, -5000, "2026-10-14"),
		apitest.Posting(food, 5000),
	)
	soon := h.Record(
		"2026-10-12",
		settling(checking, -3000, "2026-10-13"),
		apitest.Posting(food, 3000),
	)
	h.Record("2026-10-16", settling(checking, -2000, "2026-10-20"), apitest.Posting(food, 2000))
	other := h.Record(
		"2026-10-12",
		settling(savings, -4000, "2026-10-15"),
		apitest.Posting(food, 4000),
	)
	voided := h.Record(
		"2026-10-12",
		settling(checking, -9000, "2026-10-15"),
		apitest.Posting(food, 9000),
	)
	h.MustDo(
		http.MethodPost,
		"/api/v1/transactions/"+voided+"/void",
		map[string]string{"reason": "duplicate"},
		http.StatusOK,
		nil,
	)

	tests := []struct {
		name  string
		query string
		want  []string
	}{
		{
			"account on the trade day",
			"unsettled_on=2026-10-12&account_id=" + checking,
			[]string{soon, late},
		},
		{
			"account after one settles",
			"unsettled_on=2026-10-13&account_id=" + checking,
			[]string{late},
		},
		{"account after both settle", "unsettled_on=2026-10-14&account_id=" + checking, nil},
		{"every account", "unsettled_on=2026-10-13", []string{other, late}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var page struct {
				Items []struct {
					ID string `json:"id"`
				} `json:"items"`
			}
			h.MustDo(http.MethodGet, "/api/v1/transactions?"+tt.query, nil, http.StatusOK, &page)

			var got []string
			for _, tx := range page.Items {
				got = append(got, tx.ID)
			}

			if !slices.Equal(got, tt.want) {
				t.Fatalf("unsettled = %v, want %v", got, tt.want)
			}
		})
	}
}

// settling is a posting of amount on account that settles on date.
// A275 PS8: on the basis booked, an account whose posting settles after the date also states its
// balance at the institution, so an answer gives both.
func TestGetBalancesSettled(t *testing.T) {
	t.Parallel()

	h := apitest.New(t, apitest.Today("2026-10-20"))
	checking := h.Account("Checking", "asset", "checking", nil)
	savings := h.Account("Savings", "asset", "savings", nil)
	salary := h.Account("Salary", "income", "", nil)
	food := h.Account("Food", "expense", "", nil)
	h.Record("2026-10-01", apitest.Posting(checking, 1000), apitest.Posting(salary, -1000))
	h.Record("2026-10-01", apitest.Posting(savings, 500), apitest.Posting(salary, -500))
	h.Record("2026-10-20", settling(checking, -300, "2026-10-22"), apitest.Posting(food, 300))

	var booked, settled struct {
		Balances []struct {
			AccountName string      `json:"account_name"`
			Balance     tool.Money  `json:"balance"`
			Settled     *tool.Money `json:"settled"`
		} `json:"balances"`
	}
	toolOutput(t, h, "get_balances", map[string]any{}, &booked)
	toolOutput(t, h, "get_balances", map[string]any{"basis": "settled"}, &settled)

	got := map[string][2]string{}
	for _, b := range booked.Balances {
		s := ""
		if b.Settled != nil {
			s = b.Settled.Amount
		}

		got[b.AccountName] = [2]string{b.Balance.Amount, s}
	}

	want := map[string][2]string{"Checking": {"7.00", "10.00"}, "Savings": {"5.00", ""}}
	for name, w := range want {
		if got[name] != w {
			t.Errorf("%s = %v, want %v", name, got[name], w)
		}
	}

	for _, b := range settled.Balances {
		if b.Settled != nil {
			t.Errorf("basis settled: %s states settled %v", b.AccountName, b.Settled)
		}
	}
}

func settling(account string, amount int64, date string) map[string]any {
	p := apitest.Posting(account, amount)
	p["settled_on"] = date

	return p
}
