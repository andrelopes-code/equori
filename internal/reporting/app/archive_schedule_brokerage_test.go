package app

import "testing"

// A version 41 archive holds no brokerage on a schedule; the step sets it to null and keeps the
// input (A278, SB8).
func TestAddScheduleBrokerage(t *testing.T) {
	t.Parallel()

	v41 := []ArchiveTable{
		{Name: "planning_schedule", Rows: [][]byte{[]byte(`{"kind":"savings"}`)}},
		{Name: "ledger_account", Rows: [][]byte{[]byte(`{"name":"Cash"}`)}},
	}
	want := []string{`{"brokerage_id":null,"kind":"savings"}`, `{"name":"Cash"}`}

	got, err := addScheduleBrokerage(v41)
	if err != nil {
		t.Fatal(err)
	}

	for i, table := range got {
		if string(table.Rows[0]) != want[i] {
			t.Errorf("%s = %s, want %s", table.Name, table.Rows[0], want[i])
		}
	}

	if string(v41[0].Rows[0]) != `{"kind":"savings"}` {
		t.Fatalf("the step changed its input: %s", v41[0].Rows[0])
	}

	if ArchiveVersion != 42 {
		t.Fatalf("ArchiveVersion = %d, want 42", ArchiveVersion)
	}
}
