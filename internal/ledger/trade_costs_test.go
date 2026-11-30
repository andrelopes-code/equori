package ledger_test

import (
	"net/http"
	"slices"
	"testing"
)

type costsTradeOut struct {
	CostsPending bool           `json:"costs_pending"`
	NoteID       *string        `json:"note_id"`
	Fees         map[string]any `json:"fees"`
}

type costsTradeTx struct {
	ID      string        `json:"id"`
	Version int           `json:"version"`
	Trade   costsTradeOut `json:"trade"`
}

type costsNoteOut struct {
	Transactions []costsTradeTx `json:"transactions"`
}

// A274 TC1, TC2: a buy recorded with costs_pending keeps the mark and has no fees.
func TestS788TradeWithCostsPending(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)

	out := f.costsPendingBuy(t)

	if !out.Trade.CostsPending {
		t.Fatalf("costs_pending = false, want true")
	}

	if out.Trade.Fees["amount"] != float64(0) {
		t.Fatalf("fees = %v, want 0", out.Trade.Fees)
	}

	if out.Trade.NoteID != nil {
		t.Fatalf("note_id = %q, want absent", *out.Trade.NoteID)
	}
}

// A274 TC4 (S788): the list keeps the marked trade and drops it once voided.
func TestS788ListsCostsPending(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	marked := f.costsPendingBuy(t)
	f.h.MustDo(
		http.MethodPost,
		"/api/v1/trades",
		f.petr4Body("buy", "2026-11-10", 50, "10.00"),
		http.StatusCreated,
		nil,
	)

	f.expectCostsPending(t, marked.ID)

	f.h.MustDo(
		http.MethodPost,
		"/api/v1/transactions/"+marked.ID+"/void",
		map[string]string{"reason": "duplicate"},
		http.StatusOK,
		nil,
	)

	f.expectCostsPending(t)
}

// A274 TC3: an opening has no costs to wait for.
func TestS789OpeningRefusesCostsPending(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)

	body := f.petr4Body("opening", "2026-11-10", 100, "10.00")
	delete(body, "cash_account_id")
	body["costs_pending"] = true

	r := f.h.Do(http.MethodPost, "/api/v1/trades", body)

	f.h.ExpectProblem(r, http.StatusUnprocessableEntity, "validation_failed", "costs_pending")
}

// A274 TC2 (S790): every trade of a note carries the mark and the same note id.
func TestNoteCarriesCostsPending(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	f.h.MustDo(http.MethodPost, "/api/v1/instruments", security("VALE3", "stock"),
		http.StatusCreated, nil)

	body := f.noteBody("2026-11-10", 0, 0,
		f.noteOrder("buy", "PETR4", 100, "10.00"),
		f.noteOrder("buy", "VALE3", 100, "30.00"),
	)
	body["costs_pending"] = true

	var out costsNoteOut
	f.h.MustDo(http.MethodPost, notesPath, body, http.StatusCreated, &out)

	if len(out.Transactions) != 2 {
		t.Fatalf("transactions = %d, want 2", len(out.Transactions))
	}

	first, second := out.Transactions[0].Trade, out.Transactions[1].Trade
	if !first.CostsPending || !second.CostsPending {
		t.Fatalf("costs_pending = %v, %v, want true, true", first.CostsPending, second.CostsPending)
	}

	if first.NoteID == nil || *first.NoteID == "" || second.NoteID == nil ||
		*first.NoteID != *second.NoteID {
		t.Fatalf("note_id = %v, %v, want one non-empty id", first.NoteID, second.NoteID)
	}
}

// A274 TC2: a correction that does not send costs_pending clears the mark.
func TestCorrectionClearsCostsPending(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	posted := f.costsPendingBuy(t)

	trade := f.petr4Body("buy", "2026-11-10", 100, "10.00")
	trade["fees"] = map[string]any{"amount": 25, "currency": "BRL"}
	body := map[string]any{"expected_version": posted.Version, "reason": "fees", "trade": trade}

	var out costsTradeTx
	f.h.MustDo(http.MethodPut, "/api/v1/trades/"+posted.ID, body, http.StatusOK, &out)

	if out.Trade.CostsPending {
		t.Fatalf("costs_pending = true, want false")
	}
}

func (f investFixture) costsPendingBuy(t *testing.T) costsTradeTx {
	t.Helper()

	body := f.petr4Body("buy", "2026-11-10", 100, "10.00")
	body["costs_pending"] = true

	var out costsTradeTx
	f.h.MustDo(http.MethodPost, "/api/v1/trades", body, http.StatusCreated, &out)

	return out
}

// expectCostsPending checks that the trades waiting for their costs are exactly ids.
func (f investFixture) expectCostsPending(t *testing.T, ids ...string) {
	t.Helper()

	var page struct {
		Items []costsTradeTx `json:"items"`
	}
	f.h.MustDo(
		http.MethodGet,
		"/api/v1/transactions?costs_pending=true",
		nil,
		http.StatusOK,
		&page,
	)

	got := make([]string, len(page.Items))
	for i, tx := range page.Items {
		got[i] = tx.ID
	}

	if !slices.Equal(got, ids) {
		t.Fatalf("costs pending = %v, want %v", got, ids)
	}
}
