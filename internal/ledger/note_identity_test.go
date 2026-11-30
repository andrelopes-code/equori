package ledger_test

import (
	"net/http"
	"os"
	"strings"
	"testing"
)

// A273 NM1: the trades of one note share one note id; a trade recorded alone has none.
func TestNoteTradesShareOneNote(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)
	f.h.MustDo(http.MethodPost, "/api/v1/instruments", security("VALE3", "stock"),
		http.StatusCreated, nil)

	var out noteOut
	f.h.MustDo(
		http.MethodPost,
		notesPath,
		f.noteBody("2026-11-10", 251, 0,
			f.noteOrder("buy", "PETR4", 100, "30.00"),
			f.noteOrder("buy", "VALE3", 50, "60.10"),
		),
		http.StatusCreated,
		&out,
	)
	alone := f.petr4Day(t, "buy", "2026-11-11", 10, "30.00")

	var notes, trades int
	if err := f.h.Pool.QueryRow(
		t.Context(),
		`SELECT count(DISTINCT note_id), count(note_id) FROM ledger_trade
		 WHERE transaction_id = ANY($1::uuid[])`,
		[]string{out.Transactions[0].ID, out.Transactions[1].ID},
	).Scan(&notes, &trades); err != nil {
		t.Fatal(err)
	}

	if notes != 1 || trades != 2 {
		t.Fatalf("notes = %d over %d trades, want 1 over 2", notes, trades)
	}

	if id := noteOf(t, f, alone.ID); id != nil {
		t.Fatalf("trade recorded alone has note %s", *id)
	}
}

// A273 NM1: correcting a trade of a note keeps its note.
func TestCorrectionKeepsTheNote(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)

	var out noteOut
	f.h.MustDo(
		http.MethodPost,
		notesPath,
		f.noteBody("2026-11-10", 0, 0,
			f.noteOrder("buy", "PETR4", 100, "30.00"),
			f.noteOrder("buy", "PETR4", 10, "31.00"),
		),
		http.StatusCreated,
		&out,
	)
	before := noteOf(t, f, out.Transactions[0].ID)

	body := f.petr4Body("buy", "2026-11-10", 100, "30.00")
	body["fees"] = map[string]any{"amount": 120, "currency": "BRL"}
	f.h.MustDo(http.MethodPut, "/api/v1/trades/"+out.Transactions[0].ID, map[string]any{
		"expected_version": 1,
		"reason":           "fees",
		"trade":            body,
	}, http.StatusOK, nil)

	after := noteOf(t, f, out.Transactions[0].ID)
	if before == nil || after == nil || *before != *after {
		t.Fatalf("note before %v, after %v", before, after)
	}
}

// S785 (A273 NM2): the migration gives one note id to the trades recorded in one database
// transaction on one date and cash account, and none to a trade recorded alone.
func TestS785NoteBackfill(t *testing.T) {
	t.Parallel()
	f := newInvestFixture(t)

	var out noteOut
	f.h.MustDo(
		http.MethodPost,
		notesPath,
		f.noteBody("2026-11-10", 0, 0,
			f.noteOrder("buy", "PETR4", 100, "30.00"),
			f.noteOrder("buy", "PETR4", 10, "31.00"),
		),
		http.StatusCreated,
		&out,
	)
	alone := f.petr4Day(t, "buy", "2026-11-10", 5, "30.00")
	ctx := t.Context()

	if _, err := f.h.Pool.Exec(ctx, `UPDATE ledger_trade SET note_id = NULL`); err != nil {
		t.Fatal(err)
	}

	if _, err := f.h.Pool.Exec(ctx, backfillOf(t)); err != nil {
		t.Fatal(err)
	}

	first, second := noteOf(t, f, out.Transactions[0].ID), noteOf(t, f, out.Transactions[1].ID)
	if first == nil || second == nil || *first != *second {
		t.Fatalf("note trades = %v and %v, want one note", first, second)
	}

	if id := noteOf(t, f, alone.ID); id != nil {
		t.Fatalf("trade recorded alone has note %s", *id)
	}
}

// backfillOf reads the backfill statement of the migration, between its two marker comments.
func backfillOf(t *testing.T) string {
	t.Helper()

	b, err := os.ReadFile("../../db/migrations/00163_ledger_trade_note.sql")
	if err != nil {
		t.Fatal(err)
	}

	_, rest, ok := strings.Cut(string(b), "-- backfill:start")

	body, _, closed := strings.Cut(rest, "-- backfill:end")
	if !ok || !closed {
		t.Fatal("migration has no backfill markers")
	}

	return body
}

func noteOf(t *testing.T, f investFixture, transactionID string) *string {
	t.Helper()

	var id *string
	if err := f.h.Pool.QueryRow(
		t.Context(),
		`SELECT note_id::text FROM ledger_trade WHERE transaction_id = $1`,
		transactionID,
	).Scan(&id); err != nil {
		t.Fatal(err)
	}

	return id
}
