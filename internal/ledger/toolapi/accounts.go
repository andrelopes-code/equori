package toolapi

import (
	"context"
	"time"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ledger/app"
	"github.com/andrelopes-code/equori/internal/ledger/domain"
	"github.com/andrelopes-code/equori/internal/platform/page"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

type listAccountsIn struct {
	Class         accountClass `json:"class,omitzero"          jsonschema:"keep only accounts of this class; income and expense accounts are the categories of transactions"`
	IncludeClosed bool         `json:"include_closed,omitzero" jsonschema:"also list closed accounts"`
	tool.PageArgs
}

type accountView struct {
	ID              string `json:"id"`
	Name            string `json:"name"`
	Class           string `json:"class"`
	Kind            string `json:"kind,omitzero"             jsonschema:"kind of an asset or liability account, such as checking or credit_card"`
	Currency        string `json:"currency"                  jsonschema:"currency or instrument code of the account"`
	ParentID        string `json:"parent_id,omitzero"`
	ParentName      string `json:"parent_name,omitzero"`
	InstitutionName string `json:"institution_name,omitzero"`
	SystemRole      string `json:"system_role,omitzero"      jsonschema:"set on accounts the ledger creates, such as uncategorized_expense"`
	Closed          bool   `json:"closed,omitzero"`
}

type listAccountsOut struct {
	BaseCurrency string        `json:"base_currency"        jsonschema:"currency of the book's totals"`
	Accounts     []accountView `json:"accounts"`
	NextCursor   string        `json:"next_cursor,omitzero" jsonschema:"present when more accounts follow; pass it as cursor"`
}

func listAccounts(svc *app.Service) tool.Tool {
	return tool.New(tool.Spec{
		Name: "list_accounts",
		Description: "Lists the book's accounts and categories by class and then name, with the IDs the other tools take, " +
			"each account's institution, and the book's base currency. " +
			"Income and expense accounts are the categories of transactions; a child account carries its parent. " +
			"Use it to find the ID of an account or category named by the user. " +
			"Do not use it for balances: get_balances returns them.",
		Effect: tool.ReadOnly,
	}, func(ctx context.Context, booksID int64, in listAccountsIn) (listAccountsOut, error) {
		return runListAccounts(ctx, svc, booksID, in)
	})
}

func runListAccounts(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in listAccountsIn,
) (listAccountsOut, error) {
	byID, all, err := allAccounts(ctx, svc, booksID)
	if err != nil {
		return listAccountsOut{}, err
	}

	names, err := loadInstitutionNames(ctx, svc, booksID)
	if err != nil {
		return listAccountsOut{}, err
	}

	settings, err := svc.Settings(ctx, booksID)
	if err != nil {
		return listAccountsOut{}, err
	}

	views := buildAccountViews(all, byID, names, in)

	out := listAccountsOut{BaseCurrency: string(settings.BaseCurrency)}
	out.Accounts, out.NextCursor, err = tool.PageOf(
		views,
		func(v accountView) string { return v.ID },
		in.PageArgs,
	)

	return out, err
}

func loadInstitutionNames(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
) (map[uuid.UUID]string, error) {
	institutions, err := allPages(
		func(p page.Request[app.InstitutionKey]) ([]app.Institution, *app.InstitutionKey, error) {
			return svc.ListInstitutions(ctx, booksID, p)
		},
	)
	if err != nil {
		return nil, err
	}

	names := make(map[uuid.UUID]string, len(institutions))
	for _, i := range institutions {
		names[i.ID] = i.Name
	}

	return names, nil
}

func buildAccountViews(
	all []domain.Account,
	byID map[uuid.UUID]domain.Account,
	names map[uuid.UUID]string,
	in listAccountsIn,
) []accountView {
	views := []accountView{}
	for _, a := range all {
		if (in.Class != "" && string(a.Class) != string(in.Class)) ||
			(a.ClosedOn != nil && !in.IncludeClosed) {
			continue
		}

		v := accountView{
			ID: a.ID.String(), Name: a.Name, Class: string(a.Class), Kind: string(a.Kind),
			Currency:        string(a.Instrument),
			SystemRole:      string(a.SystemRole),
			Closed:          a.ClosedOn != nil,
			InstitutionName: names[a.InstitutionID],
		}
		if a.ParentID != uuid.Nil {
			v.ParentID, v.ParentName = a.ParentID.String(), byID[a.ParentID].Name
		}

		views = append(views, v)
	}

	return views
}

type basis string

func (basis) Values() []string { return []string{string(app.BasisBooked), string(app.BasisSettled)} }

type balanceClass string

func (balanceClass) Values() []string { return []string{"asset", "liability", "equity"} }

type getBalancesIn struct {
	Date  tool.Date    `json:"date,omitzero"  jsonschema:"balances at the end of this date; today when absent"`
	Basis basis        `json:"basis,omitzero" jsonschema:"booked places a posting at the transaction date, settled at the institution's settlement date; booked when absent"`
	Class balanceClass `json:"class,omitzero" jsonschema:"keep only accounts of this class"`
	tool.PageArgs
}

type balanceView struct {
	AccountID   string     `json:"account_id"`
	AccountName string     `json:"account_name"`
	Class       string     `json:"class"`
	Balance     tool.Money `json:"balance"`
	// A275 PS8: the institution still holds the cash of a trade until its settlement date.
	Settled tool.Money `json:"settled,omitzero" jsonschema:"balance in the account while a trade settles; balance is after it"`
}

type getBalancesOut struct {
	Date       tool.Date     `json:"date"`
	Basis      string        `json:"basis"`
	Balances   []balanceView `json:"balances"`
	NextCursor string        `json:"next_cursor,omitzero" jsonschema:"present when more balances follow; pass it as cursor"`
}

func getBalances(svc *app.Service) tool.Tool {
	return tool.New(tool.Spec{
		Name: "get_balances",
		Description: "Returns the balance of every asset, liability and equity account at a date, by class and then account name; " +
			"accounts with a zero balance are omitted. " +
			"Use it for how much is in accounts, cards owed or net position at a date. " +
			"Do not use it for spending by category: get_category_totals returns it; " +
			"nor for a balance over time: get_account_history returns it.",
		Effect: tool.ReadOnly,
	}, func(ctx context.Context, booksID int64, in getBalancesIn) (getBalancesOut, error) {
		return runGetBalances(ctx, svc, booksID, in)
	})
}

func runGetBalances(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	in getBalancesIn,
) (getBalancesOut, error) {
	date := in.Date.Time
	if in.Date.IsZero() {
		date = svc.Today(ctx)
	}

	b := app.Basis(in.Basis)
	if b == "" {
		b = app.BasisBooked
	}

	amounts, err := loadBalanceAmounts(ctx, svc, booksID, date, b)
	if err != nil {
		return getBalancesOut{}, err
	}

	settled, err := settledAmounts(ctx, svc, booksID, date, b)
	if err != nil {
		return getBalancesOut{}, err
	}

	_, all, err := allAccounts(ctx, svc, booksID)
	if err != nil {
		return getBalancesOut{}, err
	}

	views := buildBalanceViews(all, amounts, settled, in)

	out := getBalancesOut{Date: tool.DateOf(date), Basis: string(b)}
	out.Balances, out.NextCursor, err = tool.PageOf(
		views,
		func(v balanceView) string { return v.AccountID },
		in.PageArgs,
	)

	return out, err
}

func loadBalanceAmounts(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	date time.Time,
	b app.Basis,
) (map[uuid.UUID]tool.Money, error) {
	balances, err := svc.BalancesAt(ctx, booksID, date, b)
	if err != nil {
		return nil, err
	}

	amounts := make(map[uuid.UUID]tool.Money, len(balances))
	for _, bal := range balances {
		if !bal.Amount.IsZero() {
			amounts[bal.AccountID] = tool.MoneyOf(bal.Amount)
		}
	}

	return amounts, nil
}

// settledAmounts reads the settled balance of every account when the answer is on the basis
// booked; on the basis settled it is empty.
func settledAmounts(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	date time.Time,
	b app.Basis,
) (map[uuid.UUID]tool.Money, error) {
	out := map[uuid.UUID]tool.Money{}
	if b != app.BasisBooked {
		return out, nil
	}

	balances, err := svc.BalancesAt(ctx, booksID, date, app.BasisSettled)
	if err != nil {
		return nil, err
	}

	for _, bal := range balances {
		out[bal.AccountID] = tool.MoneyOf(bal.Amount)
	}

	return out, nil
}

func buildBalanceViews(
	all []domain.Account,
	amounts map[uuid.UUID]tool.Money,
	settled map[uuid.UUID]tool.Money,
	in getBalancesIn,
) []balanceView {
	views := []balanceView{}
	for _, a := range all {
		m, ok := amounts[a.ID]
		if !ok || (in.Class != "" && string(a.Class) != string(in.Class)) {
			continue
		}

		v := balanceView{
			AccountID:   a.ID.String(),
			AccountName: a.Name,
			Class:       string(a.Class),
			Balance:     m,
		}
		if s, ok := settled[a.ID]; ok && s != m {
			v.Settled = s
		}

		views = append(views, v)
	}

	return views
}
