package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/andrelopes-code/equori/internal/ingestion/app"
	"github.com/andrelopes-code/equori/internal/ingestion/domain"
	"github.com/andrelopes-code/equori/internal/platform/page"
	platformpg "github.com/andrelopes-code/equori/internal/platform/postgres"
)

func toConnection(row IngestionConnection) domain.Connection {
	return domain.Connection{
		ID:               row.ID,
		BooksID:          row.BooksID,
		IntegrationID:    row.IntegrationID,
		ExternalID:       row.ExternalID,
		Name:             row.Name,
		ProviderStatus:   row.ProviderStatus,
		LastItemUpdateAt: row.LastItemUpdateAt,
		NextItemUpdateAt: row.NextItemUpdateAt,
		LastSyncedAt:     row.LastSyncedAt,
		ConsentExpiresAt: row.ConsentExpiresAt,
		LastError:        value(row.LastError),
		CreatedAt:        row.CreatedAt,
	}
}

func toExternalAccount(row IngestionExternalAccount) domain.ExternalAccount {
	a := domain.ExternalAccount{
		ID:             row.ID,
		BooksID:        row.BooksID,
		ConnectionID:   row.ConnectionID,
		ExternalID:     row.ExternalAccountID,
		Type:           row.Type,
		Subtype:        row.Subtype,
		Name:           row.Name,
		FormerNames:    row.FormerNames,
		NumberLast4:    value(row.NumberLast4),
		Currency:       row.Currency,
		Ignored:        row.Ignored,
		LastSyncedOn:   row.LastSyncedOn,
		LastReadAt:     row.LastReadAt,
		LastDeepReadOn: row.LastDeepReadOn,
		NameFrom:       row.NameFrom,
		NameOn:         row.NameOn,
		GoneSince:      row.GoneSince,
		HolderDigest:   row.HolderDigest,
	}
	if row.AccountID.Valid {
		a.AccountID, a.SyncFrom = &row.AccountID.UUID, row.SyncFrom
	}

	if row.BalanceOn != nil && row.BalanceAmount != nil {
		a.Balance = &domain.Balance{Date: *row.BalanceOn, Amount: *row.BalanceAmount}
	}

	return a
}

func (r *Repository) BookHolders(ctx context.Context, booksID int64) ([][]byte, error) {
	return r.q.ListBookHolders(ctx, booksID)
}

func (r *Repository) SetExternalAccountHolder(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
	digest []byte,
) error {
	return notFound(
		r.q.SetExternalAccountHolder(
			ctx,
			SetExternalAccountHolderParams{BooksID: booksID, ID: id, HolderDigest: digest},
		),
	)
}

func (r *Repository) InsertConnection(
	ctx context.Context,
	c domain.Connection,
) (domain.Connection, error) {
	var out domain.Connection

	err := pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		q := r.q.WithTx(tx)

		row, err := q.InsertConnection(ctx, InsertConnectionParams{
			BooksID:          c.BooksID,
			IntegrationID:    c.IntegrationID,
			ExternalID:       c.ExternalID,
			Name:             c.Name,
			ProviderStatus:   c.ProviderStatus,
			LastItemUpdateAt: c.LastItemUpdateAt,
		})
		if err != nil {
			return err
		}

		out = toConnection(row)
		for _, a := range c.Accounts {
			saved, err := q.InsertExternalAccount(ctx, InsertExternalAccountParams{
				BooksID:           c.BooksID,
				ConnectionID:      row.ID,
				ExternalAccountID: a.ExternalID,
				Type:              a.Type,
				Subtype:           a.Subtype,
				Name:              a.Name,
				NumberLast4:       optional(a.NumberLast4),
				Currency:          a.Currency,
				HolderDigest:      a.HolderDigest,
			})
			if err != nil {
				return err
			}

			out.Accounts = append(out.Accounts, toExternalAccount(saved))
		}

		return nil
	})
	switch {
	case violates(err, uniqueViolation, "ingestion_connection_item_key"):
		return domain.Connection{}, &domain.FieldError{
			Field:   "external_id",
			Message: "is already connected through this integration",
		}
	case err != nil:
		return domain.Connection{}, notFound(err)
	}

	return out, nil
}

func (r *Repository) InsertMissingExternalAccount(
	ctx context.Context,
	a domain.ExternalAccount,
) error {
	return notFound(r.q.InsertMissingExternalAccount(ctx, InsertMissingExternalAccountParams{
		BooksID:           a.BooksID,
		ConnectionID:      a.ConnectionID,
		ExternalAccountID: a.ExternalID,
		Type:              a.Type,
		Subtype:           a.Subtype,
		Name:              a.Name,
		NumberLast4:       optional(a.NumberLast4),
		Currency:          a.Currency,
		HolderDigest:      a.HolderDigest,
		NameFrom:          a.NameFrom,
		NameOn:            a.NameOn,
	}))
}

func (r *Repository) RenameExternalAccount(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
	name string,
	from *time.Time,
	on time.Time,
) error {
	return r.q.RenameExternalAccount(ctx, RenameExternalAccountParams{
		BooksID: booksID, ID: id, Name: name, NameFrom: from, NameOn: &on,
	})
}

func (r *Repository) SetExternalAccountGone(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
	since *time.Time,
) error {
	return r.q.SetExternalAccountGone(
		ctx,
		SetExternalAccountGoneParams{BooksID: booksID, ID: id, GoneSince: since},
	)
}

func (r *Repository) ReplaceMapping(
	ctx context.Context,
	released, mapped domain.ExternalAccount,
) (domain.ExternalAccount, error) {
	var out domain.ExternalAccount

	err := pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		repo := Repository{pool: r.pool, q: r.q.WithTx(tx)}

		if _, err := repo.SaveMapping(ctx, released); err != nil {
			return err
		}

		var err error
		out, err = repo.SaveMapping(ctx, mapped)

		return err
	})

	return out, err
}

func (r *Repository) CheckMapping(
	ctx context.Context,
	released *domain.ExternalAccount,
	mapped domain.ExternalAccount,
) error {
	return platformpg.DryRun(ctx, r.pool, func(tx pgx.Tx) error {
		repo := Repository{pool: r.pool, q: r.q.WithTx(tx)}
		if released != nil {
			if _, err := repo.SaveMapping(ctx, *released); err != nil {
				return err
			}
		}

		_, err := repo.SaveMapping(ctx, mapped)

		return err
	})
}

func (r *Repository) OpenReserveReviews(
	ctx context.Context,
	booksID int64,
	connectionID uuid.UUID,
) (int64, error) {
	return r.q.OpenReserveReviews(
		ctx,
		OpenReserveReviewsParams{BooksID: booksID, ConnectionID: connectionID},
	)
}

// withAccounts loads the external accounts of the connections in one query.
func (r *Repository) withAccounts(
	ctx context.Context,
	booksID int64,
	cs []domain.Connection,
) error {
	ids := make([]uuid.UUID, len(cs))

	index := make(map[uuid.UUID]int, len(cs))
	for i, c := range cs {
		ids[i], index[c.ID] = c.ID, i
	}

	rows, err := r.q.ExternalAccountsOf(
		ctx,
		ExternalAccountsOfParams{BooksID: booksID, ConnectionIds: ids},
	)
	if err != nil {
		return err
	}

	for _, row := range rows {
		i := index[row.ConnectionID]
		cs[i].Accounts = append(cs[i].Accounts, toExternalAccount(row))
	}

	return nil
}

func (r *Repository) Connection(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
) (domain.Connection, error) {
	row, err := r.q.GetConnection(ctx, GetConnectionParams{BooksID: booksID, ID: id})
	if err != nil {
		return domain.Connection{}, notFound(err)
	}

	cs := []domain.Connection{toConnection(row)}

	return cs[0], r.withAccounts(ctx, booksID, cs)
}

func (r *Repository) ListConnections(
	ctx context.Context,
	booksID int64,
	p page.Request[app.NameKey],
) ([]domain.Connection, *app.NameKey, error) {
	limit, name, id := namePage(p)

	rows, err := r.q.ListConnections(
		ctx,
		ListConnectionsParams{BooksID: booksID, RowLimit: limit, AfterName: name, AfterID: id},
	)
	if err != nil {
		return nil, nil, err
	}

	out, next := trimPage(rows, p.Limit, toConnection, func(row IngestionConnection) app.NameKey {
		return app.NameKey{Name: row.Name, ID: row.ID}
	})

	return out, next, r.withAccounts(ctx, booksID, out)
}

func (r *Repository) RenameConnection(
	ctx context.Context,
	booksID int64,
	id uuid.UUID,
	name string,
) error {
	n, err := r.q.RenameConnection(
		ctx,
		RenameConnectionParams{BooksID: booksID, ID: id, Name: name},
	)
	if err == nil && n == 0 {
		return app.ErrNotFound
	}

	return err
}

func (r *Repository) DeleteConnection(ctx context.Context, booksID int64, id uuid.UUID) error {
	n, err := r.q.DeleteConnection(ctx, DeleteConnectionParams{BooksID: booksID, ID: id})
	if err == nil && n == 0 {
		return app.ErrNotFound
	}

	return err
}

func (r *Repository) SaveMapping(
	ctx context.Context,
	a domain.ExternalAccount,
) (domain.ExternalAccount, error) {
	params := SaveMappingParams{
		BooksID:        a.BooksID,
		ConnectionID:   a.ConnectionID,
		ID:             a.ID,
		SyncFrom:       a.SyncFrom,
		Ignored:        a.Ignored,
		LastSyncedOn:   a.LastSyncedOn,
		LastReadAt:     a.LastReadAt,
		LastDeepReadOn: a.LastDeepReadOn,
	}
	if a.AccountID != nil {
		params.AccountID = uuid.NullUUID{UUID: *a.AccountID, Valid: true}
	}

	row, err := r.q.SaveMapping(ctx, params)
	if violates(err, uniqueViolation, "ingestion_external_account_feed_key") {
		return domain.ExternalAccount{}, &domain.FieldError{
			Field:   "account_id",
			Message: "already receives another external account",
		}
	}

	return toExternalAccount(row), notFound(err)
}

func (r *Repository) AccountFeed(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
) (domain.Feed, error) {
	var f domain.Feed
	widen := func(from, to *time.Time) {
		if from != nil && (f.From == nil || from.Before(*f.From)) {
			f.From = from
		}

		if to != nil && (f.To == nil || to.After(*f.To)) {
			f.To = to
		}
	}

	m, err := r.q.AccountMapping(
		ctx,
		AccountMappingParams{
			BooksID:   booksID,
			AccountID: uuid.NullUUID{UUID: accountID, Valid: true},
		},
	)
	switch {
	case err == nil:
		widen(m.SyncFrom, m.LastSyncedOn)
	case !errors.Is(err, pgx.ErrNoRows):
		return domain.Feed{}, err
	}

	periods, err := r.q.AccountFilePeriods(
		ctx,
		AccountFilePeriodsParams{BooksID: booksID, AccountID: accountID},
	)
	for _, p := range periods {
		widen(p.PeriodFrom, p.PeriodTo)
	}

	return f, err
}
