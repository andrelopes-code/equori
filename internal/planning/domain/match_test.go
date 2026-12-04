package domain

import (
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestFitsWindow(t *testing.T) {
	t.Parallel()

	expected := time.Date(2026, 11, 5, 0, 0, 0, 0, time.UTC)
	account, counterpart := uuid.New(), uuid.New()

	for _, window := range []int{0, 2, 7} {
		for _, distance := range []int{0, 2, 3, 7, 8} {
			t.Run(fmt.Sprintf("window %d distance %d", window, distance), func(t *testing.T) {
				t.Parallel()

				c := Candidate{
					Schedule: Schedule{
						Kind: Bill, AccountID: account, CounterpartID: counterpart,
						ToleranceBP: 1000, WindowDays: window,
					},
					Occurrence: Occurrence{ExpectedOn: expected, Amount: 10000},
				}
				tx := Transaction{
					ID:   uuid.New(),
					Date: expected.AddDate(0, 0, distance),
					Postings: []Posting{
						{AccountID: account, Amount: -10000},
						{AccountID: counterpart, Amount: 10000},
					},
				}

				if got, want := Fits(tx, c), distance <= window; got != want {
					t.Fatalf("Fits = %v, want %v", got, want)
				}
			})
		}
	}
}

// A277: a transaction without a payee fits a schedule with one; another payee does not.
func TestFitsPayee(t *testing.T) {
	t.Parallel()

	expected := time.Date(2026, 12, 4, 0, 0, 0, 0, time.UTC)
	account, counterpart := uuid.New(), uuid.New()
	payee, other := uuid.New(), uuid.New()

	tests := []struct {
		name          string
		schedulePayee uuid.UUID
		payee         uuid.UUID
		want          bool
	}{
		{"same payee", payee, payee, true},
		{"no payee on the transaction", payee, uuid.Nil, true},
		{"another payee", payee, other, false},
		{"schedule without payee", uuid.Nil, other, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			c := Candidate{
				Schedule: Schedule{
					Kind:          Income,
					AccountID:     account,
					CounterpartID: counterpart,
					PayeeID:       tt.schedulePayee,
					ToleranceBP:   100,
					WindowDays:    7,
				},
				Occurrence: Occurrence{ExpectedOn: expected, Amount: 286890},
			}
			tx := Transaction{
				ID:      uuid.New(),
				Date:    expected,
				PayeeID: tt.payee,
				Postings: []Posting{
					{AccountID: account, Amount: 286890},
					{AccountID: counterpart, Amount: -286890},
				},
			}

			if got := Fits(tx, c); got != tt.want {
				t.Fatalf("Fits = %v, want %v", got, tt.want)
			}
		})
	}
}
