package toolapi

import (
	"context"
	"time"

	"github.com/andrelopes-code/equori/internal/planning/app"
	"github.com/andrelopes-code/equori/internal/planning/domain"
	"github.com/andrelopes-code/equori/internal/platform/money"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// splitMonth is one month of the income split: the income received and each bucket's target
// on it, its real amount and whether it kept to the target (income buckets A233). An open month,
// the month of today or a later one, splits the larger of the income received and the reference
// of its plan, and only a ceiling already passed misses its target there (A233, amended on
// 2026-12-27). Unallocated is the income that no bucket and no spending took (A235). Retained is
// the yield that stayed in the investments, outside Received; absent at zero (planning coherence
// A252).
type splitMonth struct {
	Month       string        `json:"month"`
	From        string        `json:"from,omitzero"`
	Open        bool          `json:"open,omitzero"     jsonschema:"month not closed; targets split the larger of received and the plan's reference"`
	Received    tool.Money    `json:"received"`
	Unallocated tool.Money    `json:"unallocated"`
	Retained    tool.Money    `json:"retained,omitzero"`
	Buckets     []splitBucket `json:"buckets"`
}

// splitBucket holds the figures of a bucket in a month. Covered is the spending the accumulated
// balance of rollover budgets paid and GoalPaid the spending a goal paid: a ceiling bucket is
// judged on real less both. Deposited and Withdrawn belong to the bucket that takes goals, judged
// on Deposited (planning coherence A254). Each is absent at zero. Kept is absent while an open
// month is below a minimum it can still reach (budget corrections BC9).
type splitBucket struct {
	Name      string            `json:"name"`
	Target    tool.Money        `json:"target"`
	Real      tool.Money        `json:"real"`
	Covered   tool.Money        `json:"covered,omitzero"`
	GoalPaid  tool.Money        `json:"goal_paid,omitzero"`
	Deposited tool.Money        `json:"deposited,omitzero"`
	Withdrawn tool.Money        `json:"withdrawn,omitzero"`
	Kept      tool.OptionalBool `json:"kept,omitzero"      jsonschema:"absent while an open month is below a minimum"`
}

// splitMonths returns the income split of month and the five before, each month read through the
// method in force in it; nil when no month of the window has a method.
func splitMonths(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	month time.Time,
) ([]splitMonth, error) {
	h, err := svc.BucketHistory(ctx, booksID, month)
	if err != nil || len(h.Methods) == 0 {
		return nil, err
	}

	out := make([]splitMonth, len(h.Months))
	for i, m := range h.Months {
		received, err := moneyOf(m.Received, h.Currency)
		if err != nil {
			return nil, err
		}

		rest, err := moneyOf(m.Unallocated, h.Currency)
		if err != nil {
			return nil, err
		}

		out[i] = splitMonth{
			Month:       m.Month.Format(monthLayout),
			Open:        m.Open,
			Received:    received,
			Unallocated: rest,
		}
		if m.HasMethod {
			out[i].From = m.From.Format(monthLayout)
		}

		if m.Retained != 0 {
			if out[i].Retained, err = moneyOf(m.Retained, h.Currency); err != nil {
				return nil, err
			}
		}

		buckets := methodBuckets(h.Methods, m.From)
		targets := domain.BucketTargets(m.Base, buckets)

		for j, b := range buckets {
			v, err := toSplitBucket(b, m, j, targets[j], h.Currency)
			if err != nil {
				return nil, err
			}

			out[i].Buckets = append(out[i].Buckets, v)
		}
	}

	return out, nil
}

// toSplitBucket returns the figures of bucket j of the month and its verdict against target.
func toSplitBucket(
	b domain.Bucket,
	m app.BucketMonth,
	j int,
	target int64,
	currency money.Currency,
) (splitBucket, error) {
	verdict := domain.Verdict{Real: m.Real[j], Covered: m.Covered[j]}
	figures := []int64{target, m.Real[j], m.Covered[j], 0, 0, 0}

	if b.TakesGoals {
		verdict.Deposited = m.Deposited
		figures[4], figures[5] = m.Deposited, m.Withdrawn
	}

	v := splitBucket{Name: b.Name, Kept: keptOf(b, m.Open, verdict, target)}
	into := []*tool.Money{&v.Target, &v.Real, &v.Covered, &v.GoalPaid, &v.Deposited, &v.Withdrawn}

	for k, amount := range figures {
		// The target and the real amount are written at zero; the others are absent.
		if amount == 0 && k > 1 {
			continue
		}

		got, err := moneyOf(amount, currency)
		if err != nil {
			return splitBucket{}, err
		}

		*into[k] = got
	}

	return v, nil
}

// methodBuckets returns the buckets of the method that starts at from; none for a zero from.
func methodBuckets(methods []domain.Method, from time.Time) []domain.Bucket {
	for _, m := range methods {
		if m.From.Equal(from) {
			return m.Buckets
		}
	}

	return nil
}

// keptOf is the verdict of a bucket in a month; not set while an open month is below a minimum.
func keptOf(b domain.Bucket, open bool, v domain.Verdict, target int64) tool.OptionalBool {
	kept := domain.KeptTarget(b, v, target)
	undecided := !kept && open && !domain.MissedSoFar(b, v, target)

	return tool.OptionalBool{B: kept, Set: !undecided}
}
