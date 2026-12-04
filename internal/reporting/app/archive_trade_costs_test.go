package app

import "testing"

// A version 40 archive holds no pending costs on a trade; the step sets them to false and keeps
// the input (A274 TC1).
func TestAddTradeCostsPending(t *testing.T) {
	t.Parallel()

	v40 := []ArchiveTable{
		{Name: "ledger_trade", Rows: [][]byte{[]byte(`{"gross":2600000}`)}},
		{Name: "ledger_account", Rows: [][]byte{[]byte(`{"name":"Cash"}`)}},
	}
	want := []string{`{"costs_pending":false,"gross":2600000}`, `{"name":"Cash"}`}

	got, err := addTradeCostsPending(v40)
	if err != nil {
		t.Fatal(err)
	}

	for i, table := range got {
		if string(table.Rows[0]) != want[i] {
			t.Errorf("%s = %s, want %s", table.Name, table.Rows[0], want[i])
		}
	}

	if string(v40[0].Rows[0]) != `{"gross":2600000}` {
		t.Fatalf("the step changed its input: %s", v40[0].Rows[0])
	}

	if ArchiveVersion < 41 {
		t.Fatalf("ArchiveVersion = %d, want at least 41", ArchiveVersion)
	}
}
