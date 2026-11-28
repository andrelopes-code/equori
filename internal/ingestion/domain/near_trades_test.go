package domain

import (
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"
)

// A273 NM8: the unconfirmed trades of the line's sign within MatchHardLimit days, a note
// candidate with its other trades.
func TestNearTrades(t *testing.T) {
	t.Parallel()

	day := time.Date(2026, 10, 22, 0, 0, 0, 0, time.UTC)
	buy, sale, note, other, far, expense := uuid.New(), uuid.New(), uuid.New(), uuid.New(),
		uuid.New(), uuid.New()
	postings := []LedgerPosting{
		{TransactionID: buy, Date: day.AddDate(0, 0, -2), Amount: -30000, Trade: true},
		{TransactionID: sale, Date: day, Amount: 12000, Trade: true},
		{TransactionID: note, Date: day.AddDate(0, 0, -2), Amount: -60000, Trade: true,
			Others: []uuid.UUID{other}},
		{TransactionID: far, Date: day.AddDate(0, 0, -11), Amount: -30000, Trade: true},
		{TransactionID: expense, Date: day, Amount: -4590},
	}

	tests := []struct {
		name   string
		amount int64
		want   []uuid.UUID
	}{
		{name: "a debit", amount: -50000, want: []uuid.UUID{buy, note, other}},
		{name: "a credit", amount: 12000, want: []uuid.UUID{sale}},
		// A line below the smallest trade, or above all of them, pays none of their sums.
		{name: "a debit below every trade", amount: -5000, want: nil},
		{name: "a debit above all trades", amount: -200000, want: nil},
		{name: "a credit above the sale", amount: 100000, want: nil},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			got := NearTrades(MatchLine{Date: day, Amount: tc.amount}, postings)
			if !slices.Equal(got, tc.want) {
				t.Fatalf("near trades = %v, want %v", got, tc.want)
			}
		})
	}
}
