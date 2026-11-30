package ingestion_test

import (
	"net/http"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	pluggy "github.com/andrelopes-code/equori/internal/ingestion/aggregator/pluggy/client"
)

// S779 (A273 NM3, NM4): the bank debits a note of two orders in one line; the line confirms
// both trades and creates nothing.
func TestS779LineConfirmsTheNote(t *testing.T) {
	t.Parallel()
	f := newNoteFixture(t)
	trades := f.s427()

	f.debit("n1", "2026-10-22", "-6007.51")
	f.sync()

	if state, _ := f.recordOf("n1"); state != "matched" {
		t.Fatalf("record state = %s, want matched", state)
	}

	if n := f.confirmed("n1"); n != 2 {
		t.Fatalf("postings of the record = %d, want 2 (%v)", n, trades)
	}

	if n := f.count(`SELECT count(*) FROM ledger_transaction WHERE origin = 'import'`); n != 0 {
		t.Fatalf("imported transactions = %d, want 0", n)
	}
}

// S780 (A273 NM3): two notes of one day and two lines; each line confirms its note. Two notes
// of equal totals leave both lines in review, never a cross link.
func TestS780TwoNotesSameDay(t *testing.T) {
	t.Parallel()

	t.Run("different totals", func(t *testing.T) {
		t.Parallel()
		f := newNoteFixture(t)
		f.s427()
		f.note("2026-10-20", 0, f.order("buy", "PETR4", 5, "100.00"),
			f.order("buy", "VALE3", 5, "100.00"))

		f.debit("n1", "2026-10-22", "-6007.51")
		f.debit("n2", "2026-10-22", "-1000.00")
		f.sync()

		if a, b := f.confirmed("n1"), f.confirmed("n2"); a != 2 || b != 2 {
			t.Fatalf("postings of the records = %d and %d, want 2 and 2", a, b)
		}
	})

	t.Run("equal totals", func(t *testing.T) {
		t.Parallel()

		f := newNoteFixture(t)
		for range 2 {
			f.note("2026-10-20", 0, f.order("buy", "PETR4", 5, "100.00"),
				f.order("buy", "VALE3", 5, "100.00"))
		}

		f.debit("n1", "2026-10-22", "-1000.00")
		f.debit("n2", "2026-10-22", "-1000.00")
		f.sync()

		for _, id := range []string{"n1", "n2"} {
			if r := f.review(id); r.State != "needs_review" || r.ReviewReason != "ambiguous" {
				t.Fatalf("%s = %s %s, want needs_review ambiguous", id, r.State, r.ReviewReason)
			}
		}
	})
}

// S781 (A273 NM3): a note with a buy and a sale debits its net.
func TestS781NetNote(t *testing.T) {
	t.Parallel()
	f := newNoteFixture(t)
	f.note("2026-10-01", 0, f.order("buy", "PETR4", 40, "30.00"))
	f.note("2026-10-20", 0, f.order("buy", "VALE3", 100, "30.00"),
		f.order("sell", "PETR4", 40, "30.00"))

	f.debit("n1", "2026-10-22", "-1800.00")
	f.sync()

	if n := f.confirmed("n1"); n != 2 {
		t.Fatalf("postings of the record = %d, want 2", n)
	}
}

// S782 (A273 NM5): undo of the link releases every trade of the note and returns the line to
// review with the note as its candidate.
func TestS782UndoReleasesTheNote(t *testing.T) {
	t.Parallel()
	f := newNoteFixture(t)
	trades := f.s427()
	f.debit("n1", "2026-10-22", "-6007.51")
	f.sync()

	f.h.MustDo(
		http.MethodPost,
		"/api/v1/external-records/"+f.review("n1").ID+"/undo",
		nil,
		http.StatusOK,
		nil,
	)

	if n := f.confirmed("n1"); n != 0 {
		t.Fatalf("postings of the record = %d, want 0", n)
	}

	r := f.review("n1")
	if r.State != "needs_review" || r.ReviewReason != "probable" ||
		len(r.Candidates) != 1 || r.Candidates[0] != first(trades) {
		t.Fatalf("record = %+v, want probable with candidate %s", r, first(trades))
	}
}

// S786 (A273 NM3, NM4): a line a few cents off the note waits for review; matching it is
// refused and no trade changes.
func TestS786NoteOffByCents(t *testing.T) {
	t.Parallel()
	f := newNoteFixture(t)
	trades := f.s427()
	f.debit("n1", "2026-10-22", "-6007.53")
	f.sync()

	r := f.review("n1")
	if r.State != "needs_review" || len(r.Candidates) != 1 {
		t.Fatalf("record = %+v, want review with the note", r)
	}

	f.h.ExpectProblem(
		f.h.Do(http.MethodPost, "/api/v1/external-records/"+r.ID+"/resolve",
			map[string]any{"action": "match", "transaction_id": r.Candidates[0]}),
		http.StatusUnprocessableEntity,
		"match_amount",
		"transaction_id",
	)
	f.expectCash(trades, -300125, -300626)
}

// S787 (A273 NM6): the bank changes the amount of a line that confirms a note; the record goes to
// review and no trade changes.
func TestS787BankChangesTheNoteLine(t *testing.T) {
	t.Parallel()
	f := newNoteFixture(t)
	trades := f.s427()
	f.debit("n1", "2026-10-22", "-6007.51")
	f.sync()

	f.debit("n1", "2026-10-22", "-6007.60")
	f.p.SetItemUpdatedAt(nubankItem, "2026-11-12T09:00:00.000Z")
	f.sync()

	if r := f.review("n1"); r.ReviewReason != "changed" {
		t.Fatalf("record = %+v, want review reason changed", r)
	}

	f.expectCash(trades, -300125, -300626)
}

// A273 NM7: voiding one trade of a confirmed note behaves as voiding a confirmed trade alone.
func TestNoteTradeVoidKeepsTheRule(t *testing.T) {
	t.Parallel()

	void := func(t *testing.T, f noteFixture, id string) (int, string) {
		t.Helper()

		r := f.h.Do(http.MethodPost, "/api/v1/transactions/"+id+"/void",
			map[string]any{"reason": "typed twice"})
		state, _ := f.recordOf("n1")

		return r.Status, state
	}

	alone := newNoteFixture(t)
	single := alone.note("2026-10-20", 0, alone.order("buy", "PETR4", 10, "30.00"))
	alone.debit("n1", "2026-10-22", "-300.00")
	alone.sync()
	wantStatus, wantState := void(t, alone, single[0])

	f := newNoteFixture(t)
	trades := f.s427()
	f.debit("n1", "2026-10-22", "-6007.51")
	f.sync()

	if status, state := void(t, f, trades[1]); status != wantStatus || state != wantState {
		t.Fatalf("void in a note = %d %s, want %d %s", status, state, wantStatus, wantState)
	}
}

// noteFixture is a synced checking account at the institution of a brokerage.
type noteFixture struct {
	syncFixture
	brokerage, bank string
}

func newNoteFixture(t *testing.T) noteFixture {
	t.Helper()

	f := noteFixture{syncFixture: newSyncFixture(t)}
	for _, code := range []string{"PETR4", "VALE3"} {
		f.h.MustDo(http.MethodPost, "/api/v1/instruments", map[string]any{
			"code":           code,
			"type":           "stock",
			"scale":          0,
			"name":           code,
			"quote_currency": "BRL",
			"exchange":       "BVMF",
		}, http.StatusCreated, nil)
	}

	var inst struct {
		ID string `json:"id"`
	}
	f.h.MustDo(
		http.MethodPost,
		"/api/v1/institutions",
		map[string]string{"name": "Inter"},
		http.StatusCreated,
		&inst,
	)
	at := map[string]any{"institution_id": inst.ID}
	f.brokerage = f.h.Account("Inter Investimentos", "asset", "brokerage", at)
	f.bank = f.h.Account("Banco Inter", "asset", "checking", at)
	f.mapTo(pluggy.SubtypeChecking, f.bank)

	return f
}

// s427 records the note of S427 on 2026-10-20 paid from the bank: −3001.25 and −3006.26.
func (f noteFixture) s427() []string {
	return f.note("2026-10-20", 251, f.order("buy", "PETR4", 100, "30.00"),
		f.order("buy", "VALE3", 50, "60.10"))
}

// note records a brokerage note paid from the bank and returns its trades in order.
func (f noteFixture) note(date string, fees int64, orders ...map[string]any) []string {
	f.h.T().Helper()

	body := map[string]any{
		"brokerage_id":    f.brokerage,
		"cash_account_id": f.bank,
		"date":            date,
		"orders":          orders,
	}
	if fees != 0 {
		body["fees"] = apitest.BRL(fees)
	}

	var out struct {
		Transactions []struct {
			ID string `json:"id"`
		} `json:"transactions"`
	}
	f.h.MustDo(http.MethodPost, "/api/v1/brokerage-notes", body, http.StatusCreated, &out)

	ids := make([]string, len(out.Transactions))
	for i, tx := range out.Transactions {
		ids[i] = tx.ID
	}

	return ids
}

func (f noteFixture) order(side, code string, quantity int64, price string) map[string]any {
	return map[string]any{
		"side":       side,
		"instrument": code,
		"quantity":   map[string]any{"amount": quantity, "currency": code},
		"unit_price": price,
	}
}

// debit adds, or replaces, a posted line of the checking account.
func (f noteFixture) debit(id, date string, amount pluggy.Decimal) {
	f.line(pluggy.SubtypeChecking, bankLine(id, date, amount))
}

// confirmed counts the postings the record of a line confirms.
func (f noteFixture) confirmed(externalID string) int {
	return f.count(`SELECT count(*) FROM ledger_posting p
		JOIN ingestion_external_record r ON r.id = p.external_record_id
		WHERE r.external_id = $1`, externalID)
}

type noteRecord struct {
	ID, State, ReviewReason string
	Candidates              []string
}

func (f noteFixture) review(externalID string) noteRecord {
	f.h.T().Helper()

	var r noteRecord

	var reason *string
	if err := f.h.Pool.QueryRow(f.h.T().Context(), `SELECT id::text, state, review_reason,
		coalesce(candidates::text[], '{}') FROM ingestion_external_record WHERE external_id = $1`,
		externalID).Scan(&r.ID, &r.State, &reason, &r.Candidates); err != nil {
		f.h.T().Fatal(err)
	}

	if reason != nil {
		r.ReviewReason = *reason
	}

	return r
}

// expectCash checks the cash posting of each trade on the bank.
func (f noteFixture) expectCash(trades []string, amounts ...int64) {
	f.h.T().Helper()

	for i, id := range trades {
		n := f.count(`SELECT count(*) FROM ledger_posting
			WHERE transaction_id = $1 AND account_id = $2 AND amount = $3 AND NOT voided`,
			id, f.bank, amounts[i])
		if n != 1 {
			f.h.T().Fatalf("trade %s has no cash posting of %d", id, amounts[i])
		}
	}
}

// first returns the smallest of the ids, the one a note candidate names.
func first(ids []string) string {
	out := ids[0]
	for _, id := range ids[1:] {
		if id < out {
			out = id
		}
	}

	return out
}

// S783 (A273 NM8, NM9): two trades recorded apart and one line of their sum: the line waits for
// review, and the owner confirms both with it. One of them alone is match_amount.
func TestS783TradesRecordedApart(t *testing.T) {
	t.Parallel()

	setup := func(t *testing.T) (noteFixture, []string, noteRecord) {
		t.Helper()

		f := newNoteFixture(t)
		a := f.note("2026-10-20", 0, f.order("buy", "PETR4", 10, "30.00"))
		b := f.note("2026-10-20", 0, f.order("buy", "VALE3", 10, "20.00"))
		f.debit("n1", "2026-10-22", "-500.00")
		f.sync()

		r := f.review("n1")
		if r.State != "needs_review" || r.ReviewReason != "unlinked_trades" {
			t.Fatalf("record = %+v, want needs_review unlinked_trades", r)
		}

		if n := f.count(`SELECT count(*) FROM ledger_transaction WHERE origin = 'import'`); n != 0 {
			t.Fatalf("imported transactions = %d, want 0", n)
		}

		return f, []string{a[0], b[0]}, r
	}

	t.Run("both trades", func(t *testing.T) {
		t.Parallel()
		f, trades, r := setup(t)

		f.h.MustDo(http.MethodPost, "/api/v1/external-records/"+r.ID+"/resolve",
			map[string]any{"action": "match", "transaction_ids": trades}, http.StatusOK, nil)

		if state, _ := f.recordOf("n1"); state != "matched" {
			t.Fatalf("record state = %s, want matched", state)
		}

		if n := f.confirmed("n1"); n != 2 {
			t.Fatalf("postings of the record = %d, want 2", n)
		}
	})

	t.Run("one trade", func(t *testing.T) {
		t.Parallel()
		f, trades, r := setup(t)

		f.h.ExpectProblem(
			f.h.Do(http.MethodPost, "/api/v1/external-records/"+r.ID+"/resolve",
				map[string]any{"action": "match", "transaction_ids": trades[:1]}),
			http.StatusUnprocessableEntity,
			"match_amount",
			"transaction_ids",
		)
	})

	t.Run("a reader", func(t *testing.T) {
		t.Parallel()
		f, trades, r := setup(t)
		reader := f.h.JoinAs("reader@example.com", f.h.OwnerID(), "read")

		f.h.ExpectProblem(
			f.h.Call(reader, http.MethodPost, "/api/v1/external-records/"+r.ID+"/resolve",
				map[string]any{"action": "match", "transaction_ids": trades}),
			http.StatusForbidden,
			"book_role_required",
			"",
		)
	})
}

// S784 (A273 NM8): a credit near unconfirmed buys, and a debit with no trade near, are created.
func TestS784LinesNotNearTradesAreCreated(t *testing.T) {
	t.Parallel()

	t.Run("a credit near buys", func(t *testing.T) {
		t.Parallel()
		f := newNoteFixture(t)
		f.note("2026-10-20", 0, f.order("buy", "PETR4", 10, "30.00"))
		f.debit("n1", "2026-10-22", "1000.00")
		f.sync()

		if state, _ := f.recordOf("n1"); state != "created" {
			t.Fatalf("record state = %s, want created", state)
		}
	})

	t.Run("a debit without trades", func(t *testing.T) {
		t.Parallel()
		f := newNoteFixture(t)
		f.debit("n1", "2026-10-22", "-45.90")
		f.sync()

		if state, _ := f.recordOf("n1"); state != "created" {
			t.Fatalf("record state = %s, want created", state)
		}
	})
}

// A273 NM8: a trade that another line of the same batch confirms is no longer unconfirmed, so it
// sends no line to review.
func TestTradeLinkedInTheBatchSendsNoLineToReview(t *testing.T) {
	t.Parallel()
	f := newNoteFixture(t)
	f.note("2026-10-20", 0, f.order("buy", "PETR4", 10, "30.00"))
	f.debit("n1", "2026-10-22", "-300.00")
	f.debit("n2", "2026-10-22", "-280.00")
	f.sync()

	if state, _ := f.recordOf("n1"); state != "matched" {
		t.Fatalf("n1 state = %s, want matched", state)
	}

	if r := f.review("n2"); r.State != "created" {
		t.Fatalf("n2 = %+v, want created", r)
	}
}

// S795, #78 (A274 TC16): a line a few cents off a trade alone waits for its costs; the match is
// match_amount and the trade keeps its postings and its date.
func TestTradeAloneOffByCents(t *testing.T) {
	t.Parallel()
	f := newNoteFixture(t)
	trade := f.note("2026-10-20", 0, f.order("buy", "PETR4", 10, "30.00"))
	f.debit("n1", "2026-10-22", "-300.03")
	f.sync()

	r := f.review("n1")
	if r.State != "needs_review" || len(r.Candidates) != 1 {
		t.Fatalf("record = %+v, want review with the trade", r)
	}

	f.h.ExpectProblem(
		f.h.Do(http.MethodPost, "/api/v1/external-records/"+r.ID+"/resolve",
			map[string]any{"action": "match", "transaction_id": r.Candidates[0]}),
		http.StatusUnprocessableEntity,
		"match_amount",
		"transaction_id",
	)
	f.expectCash(trade, -30000)
	f.expectTradeDate(trade[0], "2026-10-20")
}

// S796, #78 (A274 TC16): the bank changes the amount of a line that confirms a trade alone; the record
// goes to review and the trade does not change.
func TestBankChangesTheLineOfATradeAlone(t *testing.T) {
	t.Parallel()
	f := newNoteFixture(t)
	trade := f.note("2026-10-20", 0, f.order("buy", "PETR4", 10, "30.00"))
	f.debit("n1", "2026-10-22", "-300.00")
	f.sync()

	f.debit("n1", "2026-10-22", "-300.07")
	f.p.SetItemUpdatedAt(nubankItem, "2026-11-12T09:00:00.000Z")
	f.sync()

	if r := f.review("n1"); r.ReviewReason != "changed" {
		t.Fatalf("record = %+v, want review reason changed", r)
	}

	f.expectCash(trade, -30000)
	f.expectTradeDate(trade[0], "2026-10-20")
}

// expectTradeDate checks that the trade id is still dated on its trade date.
func (f noteFixture) expectTradeDate(id, date string) {
	f.h.T().Helper()

	n := f.count(`SELECT count(*) FROM ledger_transaction WHERE id = $1 AND date = $2`, id, date)
	if n != 1 {
		f.h.T().Fatalf("trade %s is not dated %s", id, date)
	}
}
