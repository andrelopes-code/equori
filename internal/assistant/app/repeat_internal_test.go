package app

import "testing"

// Spec 2026-12-04 PR7 and PR8: the key of a record_transaction compares the account, the date and the
// exact decimal amount.
func TestRepeatKey(t *testing.T) {
	t.Parallel()

	const base = `{"from_account_id":"a1","date":"2026-12-03","amount":"6.00","to_account_id":"c1"}`

	tests := []struct {
		name string
		tool string
		args string
		refs map[string]string
		want string
		ok   bool
	}{
		{name: "record", tool: "record_transaction", args: base, want: "a1|2026-12-03|6", ok: true},
		{
			name: "same amount written without decimals",
			tool: "record_transaction",
			args: `{"from_account_id":"a1","date":"2026-12-03","amount":"6"}`,
			want: "a1|2026-12-03|6",
			ok:   true,
		},
		{
			name: "another amount",
			tool: "record_transaction",
			args: `{"from_account_id":"a1","date":"2026-12-03","amount":"6.01"}`,
			want: "a1|2026-12-03|601/100",
			ok:   true,
		},
		{
			name: "account mapped in refs",
			tool: "record_transaction",
			args: base,
			refs: map[string]string{"/from_account_id": "p"},
		},
		{name: "another tool", tool: "change_transaction", args: base},
		{
			name: "amount that is not a number",
			tool: "record_transaction",
			args: `{"from_account_id":"a1","date":"2026-12-03","amount":"x"}`,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			got, ok := repeatKey(tt.tool, []byte(tt.args), tt.refs)
			if got != tt.want || ok != tt.ok {
				t.Fatalf("repeatKey = %q, %v; want %q, %v", got, ok, tt.want, tt.ok)
			}
		})
	}
}
