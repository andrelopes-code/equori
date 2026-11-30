package ledger_test

import (
	"fmt"
	"net/http"
	"slices"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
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

// A274 TC5, TC7 (S790): the fees of the note split by gross over its trades, each a new version.
func TestS790SetNoteCosts(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	note := f.costsPendingNote(t)

	var out noteOut
	f.h.MustDo(
		http.MethodPut,
		"/api/v1/trades/"+note.Transactions[0].ID+"/costs",
		map[string]any{"fees": apitest.BRL(40)},
		http.StatusOK,
		&out,
	)

	if len(out.Transactions) != 2 {
		t.Fatalf("transactions = %d, want 2", len(out.Transactions))
	}

	f.expectCash(t, out.Transactions[0], -100010, "2026-11-12")
	f.expectCash(t, out.Transactions[1], -300030, "2026-11-12")

	for _, tx := range note.Transactions {
		var versions struct {
			Items []struct {
				Version int    `json:"version"`
				Reason  string `json:"reason"`
			} `json:"items"`
		}
		f.h.MustDo(
			http.MethodGet,
			"/api/v1/transactions/"+tx.ID+"/versions",
			nil,
			http.StatusOK,
			&versions,
		)

		if len(versions.Items) != 1 || versions.Items[0].Version != 1 ||
			versions.Items[0].Reason != "costs of the brokerage note" {
			t.Fatalf("versions of %s = %+v, want version 1 replaced for the costs", tx.ID, versions)
		}
	}

	f.expectVersions(t, note, 2)

	f.expectCostsPending(t)
}

// A274 TC5 (S791): a trade recorded alone takes the whole costs; another trade is untouched.
func TestS791SetCostsOfATradeAlone(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	marked := f.costsPendingBuy(t)

	var other costsTradeTx
	f.h.MustDo(
		http.MethodPost,
		"/api/v1/trades",
		f.petr4Body("buy", "2026-11-10", 50, "10.00"),
		http.StatusCreated,
		&other,
	)

	var out noteOut
	f.h.MustDo(
		http.MethodPut,
		"/api/v1/trades/"+marked.ID+"/costs",
		map[string]any{"fees": apitest.BRL(25)},
		http.StatusOK,
		&out,
	)

	if len(out.Transactions) != 1 {
		t.Fatalf("transactions = %d, want 1", len(out.Transactions))
	}

	f.expectCash(t, out.Transactions[0], -100025, "2026-11-12")

	var got costsTradeTx
	f.h.MustDo(http.MethodGet, "/api/v1/transactions/"+other.ID, nil, http.StatusOK, &got)

	if got.Version != 1 {
		t.Fatalf("version of the other trade = %d, want 1", got.Version)
	}
}

// A274 TC6 (S792): taxes need a sale in the note; nothing changes.
func TestS792SetCostsTaxesWithoutSale(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	note := f.costsPendingNote(t)

	r := f.h.Do(
		http.MethodPut,
		"/api/v1/trades/"+note.Transactions[0].ID+"/costs",
		map[string]any{"fees": apitest.BRL(40), "taxes": apitest.BRL(100)},
	)

	f.h.ExpectProblem(r, http.StatusUnprocessableEntity, "validation_failed", "taxes")
	f.expectVersions(t, note, 1)
}

// A274 TC5 (S793): a voided trade is not found; a reader cannot set costs.
func TestS793SetCostsRoles(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	note := f.costsPendingNote(t)
	path := "/api/v1/trades/" + note.Transactions[0].ID + "/costs"
	body := map[string]any{"fees": apitest.BRL(40)}

	reader := f.h.JoinAs("reader@example.com", f.h.OwnerID(), "read")
	f.h.ExpectProblem(
		f.h.Call(reader, http.MethodPut, path, body),
		http.StatusForbidden, "book_role_required", "",
	)

	f.h.MustDo(
		http.MethodPost,
		"/api/v1/transactions/"+note.Transactions[0].ID+"/void",
		map[string]string{"reason": "duplicate"},
		http.StatusOK,
		nil,
	)
	f.h.ExpectProblem(
		f.h.Do(http.MethodPut, path, body),
		http.StatusNotFound, "not_found", "",
	)
}

// A274 TC5: the split covers the trades of the note not voided.
func TestSetCostsSkipsVoided(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	note := f.costsPendingNote(t)

	f.h.MustDo(
		http.MethodPost,
		"/api/v1/transactions/"+note.Transactions[1].ID+"/void",
		map[string]string{"reason": "duplicate"},
		http.StatusOK,
		nil,
	)

	var out noteOut
	f.h.MustDo(
		http.MethodPut,
		"/api/v1/trades/"+note.Transactions[0].ID+"/costs",
		map[string]any{"fees": apitest.BRL(40)},
		http.StatusOK,
		&out,
	)

	if len(out.Transactions) != 1 {
		t.Fatalf("transactions = %d, want 1", len(out.Transactions))
	}

	f.expectCash(t, out.Transactions[0], -100040, "2026-11-12")
}

// A274 TC8: a later sale of the holding refuses the change; nothing changes.
func TestSetCostsLaterSale(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	buy := f.costsPendingBuy(t)
	f.petr4Day(t, "sell", "2026-11-12", 10, "11.00")

	r := f.h.Do(
		http.MethodPut,
		"/api/v1/trades/"+buy.ID+"/costs",
		map[string]any{"fees": apitest.BRL(25)},
	)

	f.h.ExpectProblem(r, http.StatusConflict, "later_sale_exists", "")

	var got costsTradeTx
	f.h.MustDo(http.MethodGet, "/api/v1/transactions/"+buy.ID, nil, http.StatusOK, &got)

	if got.Version != 1 {
		t.Fatalf("version = %d, want 1", got.Version)
	}
}

// A274 TC5, TC7: a sale with taxes keeps its taxes category and takes the taxes of the note.
func TestSetCostsSaleKeepsTaxesCategory(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	f.petr4Day(t, "buy", "2026-11-03", 100, "10.00")
	taxes := f.h.Account("Brokerage taxes", "expense", "", nil)

	body := f.noteBody("2026-11-10", 0, 5, f.noteOrder("sell", "PETR4", 50, "13.00"))
	body["taxes_category_id"] = taxes

	var note noteOut
	f.h.MustDo(http.MethodPost, notesPath, body, http.StatusCreated, &note)

	var out noteOut
	f.h.MustDo(
		http.MethodPut,
		"/api/v1/trades/"+note.Transactions[0].ID+"/costs",
		map[string]any{"fees": apitest.BRL(40), "taxes": apitest.BRL(10)},
		http.StatusOK,
		&out,
	)

	f.expectCash(t, out.Transactions[0], 64950, "2026-11-12")

	for _, p := range out.Transactions[0].Postings {
		if p.AccountID == taxes && p.Amount["amount"] == float64(10) {
			return
		}
	}

	t.Fatalf("postings = %+v, want 10 on the taxes category", out.Transactions[0].Postings)
}

// costsPendingNote records the note of PETR4 and VALE3 buys marked as waiting for its costs.
func (f investFixture) costsPendingNote(t *testing.T) noteOut {
	t.Helper()
	f.h.MustDo(http.MethodPost, "/api/v1/instruments", security("VALE3", "stock"),
		http.StatusCreated, nil)

	body := f.noteBody("2026-11-10", 0, 0,
		f.noteOrder("buy", "PETR4", 100, "10.00"),
		f.noteOrder("buy", "VALE3", 100, "30.00"),
	)
	body["costs_pending"] = true

	var out noteOut
	f.h.MustDo(http.MethodPost, notesPath, body, http.StatusCreated, &out)

	return out
}

// A274 TC7 (S794): a note that buys and sells one security on its date gets, once its costs are set, the
// trades it gets when recorded with those costs: the sale of the group is rebuilt after the buy.
func TestSetCostsOfADayTrade(t *testing.T) {
	t.Parallel()
	pending := newInvestFixture(t)
	orders := []map[string]any{
		pending.noteOrder("buy", "PETR4", 100, "10.00"),
		pending.noteOrder("sell", "PETR4", 40, "12.00"),
	}

	body := pending.noteBody("2026-11-10", 0, 0, orders...)
	body["costs_pending"] = true

	var recorded noteOut
	pending.h.MustDo(http.MethodPost, notesPath, body, http.StatusCreated, &recorded)

	var set noteOut
	pending.h.MustDo(
		http.MethodPut,
		"/api/v1/trades/"+recorded.Transactions[0].ID+"/costs",
		map[string]any{"fees": apitest.BRL(88)},
		http.StatusOK,
		&set,
	)

	direct := newInvestFixture(t)

	var want noteOut
	direct.h.MustDo(
		http.MethodPost,
		notesPath,
		direct.noteBody("2026-11-10", 88, 0, orders...),
		http.StatusCreated,
		&want,
	)

	for i := range want.Transactions {
		if got, w := tradeFigures(
			set.Transactions[i],
		), tradeFigures(
			want.Transactions[i],
		); got != w {
			t.Fatalf("order %d = %s, want %s", i, got, w)
		}
	}
}

// tradeFigures lists the amounts and weights of the postings of tx and the cost of its trade.
func tradeFigures(tx dayTradeTxFull) string {
	figures := fmt.Sprint(tx.Trade.Cost, tx.Trade.DayTradeQuantity, tx.Trade.DayTradeCost)
	for _, p := range tx.Postings {
		figures += fmt.Sprint(" ", p.Amount, p.Weight)
	}

	return figures
}

// expectVersions checks that every trade of note is still at version want.
func (f investFixture) expectVersions(t *testing.T, note noteOut, want int) {
	t.Helper()

	for _, tx := range note.Transactions {
		var got costsTradeTx
		f.h.MustDo(http.MethodGet, "/api/v1/transactions/"+tx.ID, nil, http.StatusOK, &got)

		if got.Version != want {
			t.Fatalf("version of %s = %d, want %d", tx.ID, got.Version, want)
		}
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
