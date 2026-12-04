package ledger_test

import (
	"net/http"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
)

// A statement line carries the payee of its transaction and the accounts on the other side of
// it, so a phone reads the line as a transaction is read elsewhere: the category's mark, the payee
// as its title (spec 2026-12-01-phone-statement-detail-design, SD6).
func TestStatementPostingNamesPayeeAndCounterAccounts(t *testing.T) {
	t.Parallel()
	c := newCardSetup(t, "2026-11-12")
	var payee struct {
		ID string `json:"id"`
	}
	c.h.MustDo(http.MethodPost, "/api/v1/payees", map[string]string{"name": "Madero"},
		http.StatusCreated, &payee)
	var dinner struct {
		ID string `json:"id"`
	}
	c.h.MustDo(
		http.MethodPost,
		"/api/v1/transactions",
		map[string]any{
			"date":        "2026-10-20",
			"description": "Almoço",
			"payee_id":    payee.ID,
			"postings": []map[string]any{
				apitest.Posting(c.card, -7920),
				apitest.Posting(c.food, 7920),
			},
		},
		http.StatusCreated,
		&dinner,
	)
	plain := c.purchase("2026-10-21", 1000)

	var detail struct {
		Postings []struct {
			TransactionID     string   `json:"transaction_id"`
			PayeeID           *string  `json:"payee_id"`
			CounterAccountIDs []string `json:"counter_account_ids"`
		} `json:"postings"`
	}
	c.h.MustDo(http.MethodGet, "/api/v1/statements/"+statements(t, c.h, c.card)["2026-11"].ID,
		nil, http.StatusOK, &detail)

	got := map[string]int{}
	for i, p := range detail.Postings {
		got[p.TransactionID] = i
	}

	d := detail.Postings[got[dinner.ID]]
	if d.PayeeID == nil || *d.PayeeID != payee.ID {
		t.Errorf("payee_id = %v, want %s", d.PayeeID, payee.ID)
	}

	if len(d.CounterAccountIDs) != 1 || d.CounterAccountIDs[0] != c.food {
		t.Errorf("counter_account_ids = %v, want [%s]", d.CounterAccountIDs, c.food)
	}

	p := detail.Postings[got[plain]]
	if p.PayeeID != nil {
		t.Errorf("payee_id of a transaction without payee = %v, want absent", *p.PayeeID)
	}

	if len(p.CounterAccountIDs) != 1 || p.CounterAccountIDs[0] != c.food {
		t.Errorf("counter_account_ids = %v, want [%s]", p.CounterAccountIDs, c.food)
	}
}
