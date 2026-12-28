package planning_test

import (
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
)

type planView struct {
	Month          string `json:"month"`
	Currency       string `json:"currency"`
	Source         string `json:"source"`
	Fixed          *money `json:"fixed"`
	ExpectedIncome *money `json:"expected_income"`
	ExpectedItems  []struct {
		ScheduleID  string `json:"schedule_id"`
		Description string `json:"description"`
		Amount      money  `json:"amount"`
	} `json:"expected_items"`
	AverageIncome  *money `json:"average_income"`
	AverageMonths  int    `json:"average_months"`
	ReceivedIncome money  `json:"received_income"`
	Reference      *money `json:"reference"`
	Installments   money  `json:"installments"`
	// The installments' parts, one per charge.
	InstallmentItems []struct {
		TransactionID string `json:"transaction_id"`
		Description   string `json:"description"`
		CardAccountID string `json:"card_account_id"`
		Number        *int   `json:"number"`
		Count         int    `json:"count"`
		Amount        money  `json:"amount"`
	} `json:"installment_items"`
	Savings money `json:"savings"`
	// The figures of A253 are pointers: a response without the field fails the test.
	GoalDeposits          *money `json:"goal_deposits"`
	SavingsBrokerage      *money `json:"savings_brokerage"`
	GoalDepositsBrokerage *money `json:"goal_deposits_brokerage"`
	Planned               money  `json:"planned"`
	Unassigned            *money `json:"unassigned"`

	SavingsTargetBP *int   `json:"savings_target_bp"`
	SavingsRateBP   *int   `json:"savings_rate_bp"`
	SavingsTarget   *money `json:"savings_target"`
	SavingsGap      *money `json:"savings_gap"`

	Rows []struct {
		CategoryID string `json:"category_id"`
		BudgetID   string `json:"budget_id"`
		Planned    money  `json:"planned"`
		LastMonth  money  `json:"last_month"`
		Average    money  `json:"average"`
		Counted    bool   `json:"counted"`
		NextChange string `json:"next_change"`
	} `json:"rows"`
}

func (f fixture) plan(month string) planView {
	f.h.T().Helper()
	var out planView
	f.h.MustDo(http.MethodGet, "/api/v1/budget-plan?month="+month, nil, http.StatusOK, &out)

	return out
}

func amountOf(m *money) int64 {
	if m == nil {
		return -1
	}

	return m.Amount
}

// S158: the plan subtracts installments of earlier purchases and savings, not bills.
func TestS158PlanFigures(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-12-02")
	card := f.h.Card("Visa", 3, 10, "next")
	electronics := f.h.Account("Electronics", "expense", "", nil)
	purchase := func(date string, amount int64, count int) {
		f.h.MustDo(http.MethodPost, "/api/v1/installment-purchases", map[string]any{
			"card_account_id": card,
			"date":            date,
			"description":     "Purchase",
			"splits": []map[string]any{
				{"account_id": electronics, "amount": apitest.BRL(amount)},
			},
			"installment_count": count,
		}, http.StatusCreated, nil)
	}
	purchase("2026-10-20", 90000, 3)
	purchase("2026-12-02", 40000, 2)
	f.schedule(
		"income",
		f.checking,
		f.salary,
		720000,
		monthly("2026-12-01", 5, ""),
		map[string]any{"description": "Salary"},
	)
	f.schedule(
		"income",
		f.checking,
		f.salary,
		130000,
		monthly("2026-12-01", 20, ""),
		map[string]any{"description": "Freelance"},
	)
	f.schedule("savings", f.checking, f.savings, 50000, monthly("2026-12-01", 10, ""), nil)
	f.schedule("bill", f.checking, f.rent, 210000, monthly("2026-12-01", 15, ""), nil)
	f.budget(f.rent, 210000, "2026-12", false)

	var committed struct {
		Installments money `json:"installments"`
	}
	f.h.MustDo(http.MethodGet, "/api/v1/commitments?month=2026-12", nil, http.StatusOK, &committed)

	if committed.Installments.Amount != 50000 {
		t.Fatalf(
			"committed installments = %d, want both purchases' 50000",
			committed.Installments.Amount,
		)
	}

	got := f.plan("2026-12")
	if got.Month != "2026-12" || got.Currency != "BRL" || got.Source != "expected_income" {
		t.Fatalf("plan = %+v", got)
	}

	if amountOf(got.ExpectedIncome) != 850000 || len(got.ExpectedItems) != 2 ||
		amountOf(got.Reference) != 850000 {
		t.Errorf(
			"expected income = %d items %+v reference %d",
			amountOf(got.ExpectedIncome),
			got.ExpectedItems,
			amountOf(got.Reference),
		)
	}

	if got.Installments.Amount != 30000 || got.Savings.Amount != 50000 ||
		got.Planned.Amount != 210000 {
		t.Errorf(
			"installments %d savings %d planned %d, want 30000 50000 210000",
			got.Installments.Amount,
			got.Savings.Amount,
			got.Planned.Amount,
		)
	}

	if amountOf(got.Unassigned) != 850000-30000-50000-210000 {
		t.Errorf("unassigned = %d, want 560000", amountOf(got.Unassigned))
	}
}

// A cancelled installment leaves the month's installments, and an anticipated installment counts
// on the statement its anticipation charges (A129, A135).
func TestPlanInstallmentsReversed(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-12-02")
	card := f.h.Card("Visa", 3, 10, "next")
	electronics := f.h.Account("Electronics", "expense", "", nil)
	purchase := func(date string, amount int64) string {
		var out struct {
			PlanID string `json:"plan_id"`
		}
		f.h.MustDo(http.MethodPost, "/api/v1/installment-purchases", map[string]any{
			"card_account_id": card,
			"date":            date,
			"description":     "Purchase " + date,
			"splits": []map[string]any{
				{"account_id": electronics, "amount": apitest.BRL(amount)},
			},
			"installment_count": 3,
		}, http.StatusCreated, &out)

		return out.PlanID
	}

	// Statements 2026-11 to 2027-01: 30000 each.
	purchase("2026-10-20", 90000)

	// Statements 2026-10 to 2026-12; 2026-12 is cancelled.
	cancelled := purchase("2026-09-20", 60000)
	f.h.MustDo(
		http.MethodPost,
		"/api/v1/installment-plans/"+cancelled+"/cancellation",
		map[string]any{"date": "2026-11-20"},
		http.StatusCreated,
		nil,
	)

	// Statements 2026-11 to 2027-01; 2/3 and 3/3 are anticipated to 2026-12 for 55000.
	anticipated := purchase("2026-10-10", 90000)
	f.h.MustDo(
		http.MethodPost,
		"/api/v1/installment-plans/"+anticipated+"/anticipation",
		map[string]any{
			"date":             "2026-11-10",
			"from_installment": 2,
			"to_installment":   3,
			"target_statement": "2026-12",
			"amount":           apitest.BRL(55000),
		},
		http.StatusCreated,
		nil,
	)

	var committed struct {
		Installments money `json:"installments"`
	}
	f.h.MustDo(http.MethodGet, "/api/v1/commitments?month=2026-12", nil, http.StatusOK, &committed)

	tests := []struct {
		name string
		got  int64
		want int64
	}{
		{"plan 2026-12", f.plan("2026-12").Installments.Amount, 30000 + 55000},
		{"plan 2027-01", f.plan("2027-01").Installments.Amount, 30000},
		{"commitments 2026-12", committed.Installments.Amount, 30000 + 55000},
	}
	for _, tt := range tests {
		if tt.got != tt.want {
			t.Errorf("%s: installments = %d, want %d", tt.name, tt.got, tt.want)
		}
	}

	// The anticipation's charge has no installment number.
	var items []string
	for _, i := range f.plan("2026-12").InstallmentItems {
		number := "-"
		if i.Number != nil {
			number = strconv.Itoa(*i.Number)
		}

		items = append(items, fmt.Sprintf("%s %t %s/%d %d",
			i.Description, i.CardAccountID == card && i.TransactionID != "",
			number, i.Count, i.Amount.Amount))
	}

	want := []string{"Purchase 2026-10-10 true -/3 55000", "Purchase 2026-10-20 true 2/3 30000"}
	if !slices.Equal(items, want) {
		t.Errorf("installment items = %q, want %q", items, want)
	}
}

// S159: the average income divides by the months of history, at most three.
func TestS159AverageIncome(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name    string
		dates   []string
		average int64
		months  int
	}{
		{"three months", []string{"2026-09-05", "2026-10-05", "2026-11-05"}, 600000, 3},
		{"one month", []string{"2026-11-05"}, 600000, 1},
		{"no history", nil, -1, 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()

			f := newFixture(t, "2026-12-01")
			for _, d := range tt.dates {
				f.h.Record(
					d,
					apitest.Posting(f.checking, 600000),
					apitest.Posting(f.salary, -600000),
				)
			}

			got := f.plan("2026-12")
			if amountOf(got.AverageIncome) != tt.average || got.AverageMonths != tt.months {
				t.Fatalf(
					"average = %d over %d months, want %d over %d",
					amountOf(got.AverageIncome),
					got.AverageMonths,
					tt.average,
					tt.months,
				)
			}
		})
	}
}

// S160: a budget under a budgeted category is not counted again.
func TestS160NestedBudgets(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-01")
	food := f.h.Account("Food", "expense", "", nil)
	market := f.h.Account("Supermarket", "expense", "", map[string]any{"parent_id": food})
	f.budget(food, 180000, "2026-11", false)
	f.budget(market, 100000, "2026-11", false)

	got := f.plan("2026-11")
	if got.Planned.Amount != 180000 || len(got.Rows) != 2 {
		t.Fatalf("planned = %d rows %+v", got.Planned.Amount, got.Rows)
	}

	for _, r := range got.Rows {
		if r.Counted != (r.CategoryID == food) {
			t.Errorf("row %s counted = %v", r.CategoryID, r.Counted)
		}
	}
}

// S164: without a stored choice the source is the first one with a figure.
func TestS164ReferenceDefault(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-12-01")

	empty := f.plan("2026-12")
	if empty.Source != "fixed" || empty.Reference != nil || empty.Unassigned != nil ||
		empty.Fixed != nil {
		t.Fatalf("plan without history = %+v", empty)
	}

	f.h.Record(
		"2026-11-05",
		apitest.Posting(f.checking, 600000),
		apitest.Posting(f.salary, -600000),
	)

	if got := f.plan(
		"2026-12",
	); got.Source != "average_income" || amountOf(got.Reference) != 600000 ||
		amountOf(got.Unassigned) != 600000 {
		t.Fatalf("plan with history = %+v", got)
	}
}

func TestBudgetPlanMonthBounds(t *testing.T) {
	t.Parallel()

	f := newFixture(t, "2026-11-01")
	for _, m := range []string{"2027-12", "2026-13"} {
		f.h.ExpectProblem(
			f.h.Do(http.MethodGet, "/api/v1/budget-plan?month="+m, nil),
			http.StatusUnprocessableEntity,
			"validation_failed",
			"month",
		)
	}
}

func (f fixture) savePlan(month string, body map[string]any) planView {
	f.h.T().Helper()
	var out planView
	f.h.MustDo(http.MethodPut, "/api/v1/budget-plan?month="+month, body, http.StatusOK, &out)

	return out
}

func amounts(pairs ...any) []map[string]any {
	out := make([]map[string]any, 0, len(pairs)/2)
	for i := 0; i < len(pairs); i += 2 {
		out = append(out, map[string]any{"category_id": pairs[i], "amount": pairs[i+1]})
	}

	return out
}

type budgetAmounts struct {
	Amounts []struct {
		EffectiveFrom string `json:"effective_from"`
		Amount        money  `json:"amount"`
	} `json:"amounts"`
}

func (f fixture) budgetAmounts(id string) budgetAmounts {
	f.h.T().Helper()
	var out budgetAmounts
	f.h.MustDo(http.MethodGet, "/api/v1/budgets/"+id, nil, http.StatusOK, &out)

	return out
}

// S161: a plan save replaces the amount of its month and keeps the later versions.
func TestS161SaveReplacesVersion(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-10")
	food := f.h.Account("Food", "expense", "", nil)
	id := f.budget(food, 180000, "2026-11", false)
	f.h.MustDo(
		http.MethodPost,
		"/api/v1/budgets/"+id+"/amounts",
		map[string]any{"effective_from": "2027-01", "amount": apitest.BRL(200000)},
		http.StatusCreated,
		nil,
	)

	body := map[string]any{
		"source":  "average_income",
		"amounts": amounts(food, apitest.BRL(150000)),
	}
	for range 2 {
		got := f.savePlan("2026-11", body)
		if len(got.Rows) != 1 || got.Rows[0].Planned.Amount != 150000 ||
			got.Rows[0].NextChange != "2027-01" ||
			got.Planned.Amount != 150000 {
			t.Fatalf("plan = %+v", got)
		}

		b := f.budgetAmounts(id)
		if len(b.Amounts) != 2 || b.Amounts[0].EffectiveFrom != "2026-11" ||
			b.Amounts[0].Amount.Amount != 150000 ||
			b.Amounts[1].EffectiveFrom != "2027-01" ||
			b.Amounts[1].Amount.Amount != 200000 {
			t.Fatalf("amounts = %+v", b.Amounts)
		}
	}

	// A month between two versions gets its own.
	f.savePlan(
		"2026-12",
		map[string]any{"source": "average_income", "amounts": amounts(food, apitest.BRL(160000))},
	)

	if b := f.budgetAmounts(
		id,
	); len(b.Amounts) != 3 || b.Amounts[1].EffectiveFrom != "2026-12" ||
		b.Amounts[1].Amount.Amount != 160000 {
		t.Fatalf("amounts = %+v", b.Amounts)
	}
}

// A closed category keeps its budget row in the plan, so the row saves like any other.
func TestSaveChangesTheBudgetOfAClosedCategory(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-10")
	life := f.h.Account("Lifestyle", "expense", "", nil)
	id := f.budget(life, 40000, "2026-11", false)
	f.h.MustDo(
		http.MethodPost,
		"/api/v1/accounts/"+life+"/close",
		map[string]string{"closed_on": "2026-11-01"},
		http.StatusOK,
		nil,
	)

	got := f.savePlan(
		"2026-11",
		map[string]any{"source": "average_income", "amounts": amounts(life, apitest.BRL(20000))},
	)

	if len(got.Rows) != 1 || got.Rows[0].Planned.Amount != 20000 {
		t.Fatalf("plan = %+v", got)
	}

	if b := f.budgetAmounts(id); len(b.Amounts) != 1 || b.Amounts[0].Amount.Amount != 20000 {
		t.Fatalf("amounts = %+v", b.Amounts)
	}
}

type budgetList struct {
	Items []struct {
		ID         string `json:"id"`
		CategoryID string `json:"category_id"`
		Rollover   bool   `json:"rollover"`
		Amounts    []struct {
			EffectiveFrom string `json:"effective_from"`
			Amount        money  `json:"amount"`
		} `json:"amounts"`
	} `json:"items"`
}

func (f fixture) budgetList() budgetList {
	f.h.T().Helper()
	var out budgetList
	f.h.MustDo(http.MethodGet, "/api/v1/budgets", nil, http.StatusOK, &out)

	return out
}

// S162: a plan save creates the budget of a category without one, unless its amount is zero.
func TestS162SaveCreatesBudget(t *testing.T) {
	t.Parallel()

	for _, pr := range apitest.Profiles() {
		t.Run(pr.Name, func(t *testing.T) {
			t.Parallel()

			f := newFixture(t, "2026-11-10", apitest.As(pr))
			pets := f.h.Account("Pets", "expense", "", nil)
			gifts := f.h.Account("Gifts", "expense", "", nil)
			f.savePlan(
				"2026-11",
				map[string]any{
					"source":  "average_income",
					"amounts": amounts(pets, f.h.Money(21000), gifts, f.h.Money(0)),
				},
			)

			got := f.budgetList()
			if len(got.Items) != 1 {
				t.Fatalf("budgets = %+v", got.Items)
			}

			b := got.Items[0]
			if b.CategoryID != pets || b.Rollover || len(b.Amounts) != 1 ||
				b.Amounts[0].EffectiveFrom != "2026-11" ||
				b.Amounts[0].Amount.Amount != 21000 {
				t.Fatalf("budget = %+v", b)
			}
		})
	}
}

// S163: a plan save is checked as a whole before anything is written.
func TestS163SaveErrors(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-10")
	food := f.h.Account("Food", "expense", "", nil)
	old := f.h.Account("Old", "expense", "", nil)
	f.h.MustDo(
		http.MethodPost,
		"/api/v1/accounts/"+old+"/close",
		map[string]string{"closed_on": "2026-11-01"},
		http.StatusOK,
		nil,
	)
	id := f.budget(food, 180000, "2026-11", false)
	other := f.h.Login("other@example.com")
	var foreign struct {
		ID string `json:"id"`
	}

	r := f.h.Call(
		other,
		http.MethodPost,
		"/api/v1/accounts",
		map[string]any{"name": "Theirs", "class": "expense", "currency": "BRL"},
	)
	if r.Status != http.StatusCreated {
		t.Fatalf("other category: %d %s", r.Status, r.Body)
	}

	r.Decode(t, &foreign)

	usd := map[string]any{"amount": 100, "currency": "USD"}

	tests := []struct {
		name, month, field string
		body               map[string]any
	}{
		{
			"month past the horizon",
			"2027-12",
			"month",
			map[string]any{"source": "average_income", "amounts": amounts(food, apitest.BRL(1))},
		},
		{
			"category twice",
			"2026-11",
			"amounts[1].category_id",
			map[string]any{
				"source":  "average_income",
				"amounts": amounts(food, apitest.BRL(1), food, apitest.BRL(2)),
			},
		},
		{
			"another book's category",
			"2026-11",
			"amounts[0].category_id",
			map[string]any{
				"source":  "average_income",
				"amounts": amounts(foreign.ID, apitest.BRL(1)),
			},
		},
		{
			"income category",
			"2026-11",
			"amounts[0].category_id",
			map[string]any{
				"source":  "average_income",
				"amounts": amounts(f.salary, apitest.BRL(1)),
			},
		},
		{
			"closed category",
			"2026-11",
			"amounts[0].category_id",
			map[string]any{"source": "average_income", "amounts": amounts(old, apitest.BRL(1))},
		},
		{
			"negative amount",
			"2026-11",
			"amounts[0].amount",
			map[string]any{"source": "average_income", "amounts": amounts(food, apitest.BRL(-1))},
		},
		{
			"other currency",
			"2026-11",
			"amounts[0].amount.currency",
			map[string]any{"source": "average_income", "amounts": amounts(food, usd)},
		},
		{
			"fixed without an amount",
			"2026-11",
			"fixed",
			map[string]any{"source": "fixed", "amounts": amounts(food, apitest.BRL(1))},
		},
		{
			"fixed in another currency",
			"2026-11",
			"fixed.currency",
			map[string]any{
				"source":  "fixed",
				"fixed":   usd,
				"amounts": amounts(food, apitest.BRL(1)),
			},
		},
		{
			"negative fixed",
			"2026-11",
			"fixed",
			map[string]any{
				"source":  "fixed",
				"fixed":   apitest.BRL(-1),
				"amounts": amounts(food, apitest.BRL(1)),
			},
		},
	}
	for _, tt := range tests {
		t.Log(tt.name)
		f.h.ExpectProblem(
			f.h.Do(http.MethodPut, "/api/v1/budget-plan?month="+tt.month, tt.body),
			http.StatusUnprocessableEntity,
			"validation_failed",
			tt.field,
		)
	}

	if b := f.budgetAmounts(id); len(b.Amounts) != 1 || b.Amounts[0].Amount.Amount != 180000 {
		t.Errorf("amounts after errors = %+v", b.Amounts)
	}

	if got := f.budgetList(); len(got.Items) != 1 {
		t.Errorf("budgets after errors = %+v", got.Items)
	}

	if got := f.plan("2026-11"); got.Source != "fixed" {
		t.Errorf("source after errors = %s", got.Source)
	}
}

// S164: the reference choice is stored with the plan.
func TestS164ReferenceRoundTrip(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-10")

	got := f.savePlan(
		"2026-11",
		map[string]any{
			"source":  "fixed",
			"fixed":   apitest.BRL(600000),
			"amounts": []map[string]any{},
		},
	)
	if got.Source != "fixed" || amountOf(got.Fixed) != 600000 ||
		amountOf(got.Reference) != 600000 ||
		amountOf(got.Unassigned) != 600000 {
		t.Fatalf("plan = %+v", got)
	}

	if again := f.plan("2026-12"); again.Source != "fixed" || amountOf(again.Reference) != 600000 {
		t.Fatalf("next month = %+v", again)
	}
}

// S262: the plan states savings as a share of the reference, the target amount and the gap.
func TestS262SavingsRateTargetGap(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-12-02")
	f.schedule("savings", f.checking, f.savings, 120000, monthly("2026-12-01", 10, ""), nil)

	fixed := map[string]any{
		"source":  "fixed",
		"fixed":   apitest.BRL(800000),
		"amounts": []map[string]any{},
	}
	if got := f.savePlan(
		"2026-12",
		fixed,
	); got.SavingsRateBP == nil || *got.SavingsRateBP != 1500 || got.SavingsTarget != nil ||
		got.SavingsGap != nil {
		t.Fatalf("plan without a target = %+v", got)
	}

	fixed["savings_target_bp"] = 2500
	if got := f.savePlan(
		"2026-12",
		fixed,
	); amountOf(got.SavingsTarget) != 200000 ||
		amountOf(got.SavingsGap) != 80000 {
		t.Fatalf("plan with a target = target %v gap %v", got.SavingsTarget, got.SavingsGap)
	}

	f.schedule("savings", f.checking, f.savings, 80000, monthly("2026-12-01", 20, ""), nil)

	if got := f.plan(
		"2026-12",
	); amountOf(got.SavingsTarget) != 200000 ||
		amountOf(got.SavingsGap) != 0 {
		t.Fatalf("plan at the target = target %v gap %v", got.SavingsTarget, got.SavingsGap)
	}
}

// S263: the target is stored with the reference, cleared by a save without it, and kept without
// figures when the reference is zero.
func TestS263SavingsTargetStoredAndCleared(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-10")

	if got := f.plan("2026-11"); got.SavingsTargetBP != nil {
		t.Fatalf("plan before any save = %+v", got)
	}

	body := map[string]any{
		"source":            "fixed",
		"fixed":             apitest.BRL(600000),
		"savings_target_bp": 2500,
		"amounts":           []map[string]any{},
	}
	f.savePlan("2026-11", body)

	if got := f.plan("2026-12"); got.SavingsTargetBP == nil || *got.SavingsTargetBP != 2500 {
		t.Fatalf("next month = %+v", got)
	}

	body["fixed"] = apitest.BRL(0)
	if got := f.savePlan(
		"2026-11",
		body,
	); got.SavingsTargetBP == nil || *got.SavingsTargetBP != 2500 ||
		got.SavingsRateBP != nil || got.SavingsTarget != nil ||
		got.SavingsGap != nil {
		t.Fatalf("zero reference = %+v", got)
	}

	delete(body, "savings_target_bp")

	if got := f.savePlan("2026-11", body); got.SavingsTargetBP != nil {
		t.Fatalf("after a save without the field = %+v", got)
	}
}

// S264: a target outside 0 to 10000 is a 422 on its field and stores nothing.
func TestS264SavingsTargetInvalid(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-10")

	for _, bp := range []int{10001, -1} {
		body := map[string]any{
			"source":            "fixed",
			"fixed":             apitest.BRL(600000),
			"savings_target_bp": bp,
			"amounts":           []map[string]any{},
		}
		f.h.ExpectProblem(
			f.h.Do(http.MethodPut, "/api/v1/budget-plan?month=2026-11", body),
			http.StatusUnprocessableEntity,
			"validation_failed",
			"savings_target_bp",
		)
	}

	if got := f.plan(
		"2026-11",
	); got.SavingsTargetBP != nil ||
		got.Source == "fixed" && got.Fixed != nil {
		t.Fatalf("plan after errors = %+v", got)
	}
}

func TestSavePlanListsOnlyItsCategories(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-10")
	food := f.h.Account("Food", "expense", "", nil)
	health := f.h.Account("Health", "expense", "", nil)
	f.budget(food, 180000, "2026-11", false)
	hid := f.budget(health, 48000, "2026-11", false)
	f.savePlan(
		"2026-11",
		map[string]any{"source": "average_income", "amounts": amounts(food, apitest.BRL(150000))},
	)

	if b := f.budgetAmounts(hid); len(b.Amounts) != 1 || b.Amounts[0].Amount.Amount != 48000 {
		t.Fatalf("health amounts = %+v", b.Amounts)
	}
}

// A realized income counts the amount it received; an expected income and savings keep the
// expected amount.
func TestPlanCountsTheReceivedIncome(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-01")
	salary := f.schedule(
		"income",
		f.checking,
		f.salary,
		275200,
		monthly("2026-11-01", 5, ""),
		map[string]any{"description": "Salary"},
	)
	f.schedule(
		"income",
		f.checking,
		f.salary,
		130000,
		monthly("2026-11-01", 20, ""),
		map[string]any{"description": "Freelance"},
	)
	f.schedule("savings", f.checking, f.savings, 50000, monthly("2026-11-01", 10, ""), nil)

	f.h.Record(
		"2026-11-05",
		apitest.Posting(f.checking, 275142),
		apitest.Posting(f.salary, -275142),
	)
	f.pay("2026-11-10", 49900, f.savings, "")

	if o := f.occurrence(salary, 1); o.State != "realized" {
		t.Fatalf("salary occurrence = %+v, want realized", o)
	}

	got := f.plan("2026-11")
	if amountOf(got.ExpectedIncome) != 275142+130000 || got.Savings.Amount != 50000 {
		t.Fatalf(
			"expected income = %d savings = %d, want 405142 50000",
			amountOf(got.ExpectedIncome),
			got.Savings.Amount,
		)
	}

	if len(got.ExpectedItems) != 2 ||
		got.ExpectedItems[0].Amount.Amount+got.ExpectedItems[1].Amount.Amount != 405142 {
		t.Errorf("expected items = %+v, want 275142 and 130000", got.ExpectedItems)
	}
}

// A foreign-currency income converts the received amount, not the expected one (P8 amendment A72).
func TestPlanConvertsTheReceivedForeignIncome(t *testing.T) {
	t.Parallel()
	f := newFixture(t, "2026-11-01")
	wise := f.h.Account("Wise USD", "asset", "checking", map[string]any{"currency": "USD"})
	f.h.MustDo(http.MethodPost, "/api/v1/schedules", map[string]any{
		"kind":           "income",
		"account_id":     wise,
		"counterpart_id": f.salary,
		"description":    "Contract",
		"amount":         usd(50000),
		"recurrence":     monthly("2026-11-05", 5, ""),
	}, http.StatusCreated, nil)
	f.price(t, "2026-10-30", "5.5")

	f.h.Record("2026-11-05",
		map[string]any{"account_id": wise, "amount": usd(49900), "weight": apitest.BRL(274450)},
		apitest.Posting(f.salary, -274450),
	)
	f.h.Dispatch()

	if got := f.plan("2026-11"); amountOf(got.ExpectedIncome) != 274450 {
		t.Fatalf(
			"expected income = %d, want 49900 USD at 5.5 = 274450",
			amountOf(got.ExpectedIncome),
		)
	}
}
