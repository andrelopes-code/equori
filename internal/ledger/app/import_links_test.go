package app

import (
	"reflect"
	"testing"
	"time"

	"github.com/google/uuid"
)

// A273 NM3: the unconfirmed postings of one note are one candidate, their sum; a posting
// without a note, and a note with one unconfirmed posting left, stay as they are.
func TestCollapseNotes(t *testing.T) {
	t.Parallel()

	day := time.Date(2026, 11, 26, 0, 0, 0, 0, time.UTC)
	note, other := uuid.New(), uuid.New()
	b5p2, lftb, mund, alone := ids(4)

	tests := []struct {
		name string
		rows []UnlinkedPosting
		want []UnlinkedPosting
	}{
		{
			name: "a note of two trades and a trade alone",
			rows: []UnlinkedPosting{
				{TransactionID: lftb, Date: day, Amount: -12938, NoteID: note, Trade: true},
				{TransactionID: mund, Date: day.AddDate(0, 0, -1), Amount: -21099, Trade: true},
				{TransactionID: b5p2, Date: day, Amount: -23066, NoteID: note, Trade: true,
					Description: "Compra de ETFs"},
			},
			want: []UnlinkedPosting{
				{TransactionID: mund, Date: day.AddDate(0, 0, -1), Amount: -21099, Trade: true},
				{TransactionID: b5p2, Date: day, Amount: -36004, NoteID: note, Trade: true,
					Description: "Compra de ETFs", Others: []uuid.UUID{lftb}},
			},
		},
		{
			name: "a note with one unconfirmed trade left",
			rows: []UnlinkedPosting{
				{TransactionID: lftb, Date: day, Amount: -12938, NoteID: note, Trade: true},
				{TransactionID: alone, Date: day, Amount: -4590},
			},
			want: []UnlinkedPosting{
				{TransactionID: lftb, Date: day, Amount: -12938, NoteID: note, Trade: true},
				{TransactionID: alone, Date: day, Amount: -4590},
			},
		},
		{
			name: "a buy and a sale of one note sum to the net",
			rows: []UnlinkedPosting{
				{TransactionID: b5p2, Date: day, Amount: -300000, NoteID: other, Trade: true},
				{TransactionID: lftb, Date: day, Amount: 120000, NoteID: other, Trade: true},
			},
			want: []UnlinkedPosting{
				{TransactionID: b5p2, Date: day, Amount: -180000, NoteID: other, Trade: true,
					Others: []uuid.UUID{lftb}},
			},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			got := collapseNotes(tc.rows)
			if len(got) != len(tc.want) {
				t.Fatalf("got %d candidates, want %d: %+v", len(got), len(tc.want), got)
			}

			for i := range got {
				if !reflect.DeepEqual(got[i], tc.want[i]) {
					t.Errorf("candidate %d = %+v, want %+v", i, got[i], tc.want[i])
				}
			}
		})
	}
}

// ids returns n ascending UUIDv7 values, as transaction ids are.
func ids(n int) (a, b, c, d uuid.UUID) {
	out := make([]uuid.UUID, n)
	for i := range out {
		out[i] = uuid.Must(uuid.NewV7())
	}

	return out[0], out[1], out[2], out[3]
}
