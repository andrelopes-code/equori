package app

import "testing"

// A version 39 archive holds no note on a trade; the step sets it to null and keeps the input
// (A273 NM1).
func TestAddTradeNotes(t *testing.T) {
	t.Parallel()

	v39 := []ArchiveTable{
		{Name: "ledger_trade", Rows: [][]byte{[]byte(`{"gross":2600000}`)}},
		{Name: "ledger_account", Rows: [][]byte{[]byte(`{"name":"Cash"}`)}},
	}
	want := []string{`{"gross":2600000,"note_id":null}`, `{"name":"Cash"}`}

	got, err := addTradeNotes(v39)
	if err != nil {
		t.Fatal(err)
	}

	for i, table := range got {
		if string(table.Rows[0]) != want[i] {
			t.Errorf("%s = %s, want %s", table.Name, table.Rows[0], want[i])
		}
	}

	if string(v39[0].Rows[0]) != `{"gross":2600000}` {
		t.Fatalf("the step changed its input: %s", v39[0].Rows[0])
	}

	if ArchiveVersion < 40 {
		t.Fatalf("ArchiveVersion = %d, want at least 40", ArchiveVersion)
	}
}
