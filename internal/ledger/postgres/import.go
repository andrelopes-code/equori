package postgres

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/andrelopes-code/equori/internal/ledger/app"
	"github.com/andrelopes-code/equori/internal/ledger/domain"
	"github.com/andrelopes-code/equori/internal/platform/money"
)

func (r *Repository) TransactionByExternalRecord(
	ctx context.Context,
	booksID int64,
	recordID uuid.UUID,
) (uuid.UUID, error) {
	id, err := r.q.GetTransactionIDByExternalRecord(
		ctx,
		GetTransactionIDByExternalRecordParams{
			BooksID:          booksID,
			ExternalRecordID: nullUUID(recordID),
		},
	)

	return id, notFound(err)
}

func (r *Repository) UnlinkedPostings(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
	from, to time.Time,
) ([]app.UnlinkedPosting, error) {
	rows, err := r.q.ListUnlinkedPostings(
		ctx,
		ListUnlinkedPostingsParams{
			BooksID:   booksID,
			AccountID: accountID,
			FromDate:  from,
			ToDate:    to,
		},
	)

	return mapAll(rows, func(row ListUnlinkedPostingsRow) app.UnlinkedPosting {
		return app.UnlinkedPosting{
			TransactionID: row.TransactionID,
			Date:          row.BookedOn,
			Amount:        row.Amount,
			PayeeID:       row.PayeeID.UUID,
			Description:   row.Description,
			Trade:         row.Trade,
			NoteID:        row.NoteID.UUID,
		}
	}), err
}

func (r *Repository) UnconfirmedPostings(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
	from, to time.Time,
) ([]app.UnlinkedPosting, error) {
	rows, err := r.q.ListUnconfirmedPostings(
		ctx,
		ListUnconfirmedPostingsParams{
			BooksID:   booksID,
			AccountID: accountID,
			FromDate:  from,
			ToDate:    to,
		},
	)

	return mapAll(rows, func(row ListUnconfirmedPostingsRow) app.UnlinkedPosting {
		return app.UnlinkedPosting{
			TransactionID: row.TransactionID,
			Date:          row.ExpectedOn,
			Amount:        row.Amount,
			PayeeID:       row.PayeeID.UUID,
			Description:   row.Description,
			StatementID:   row.StatementID.UUID,
		}
	}), err
}

func (r *Repository) LinkExternalRecord(
	ctx context.Context,
	booksID int64,
	postingID, recordID uuid.UUID,
) error {
	err := r.q.LinkExternalRecord(
		ctx,
		LinkExternalRecordParams{
			BooksID:          booksID,
			ID:               postingID,
			ExternalRecordID: nullUUID(recordID),
		},
	)
	if pgErr, ok := errors.AsType[*pgconn.PgError](err); ok && pgErr.Code == uniqueViolation {
		return app.ErrAlreadyMatched
	}

	return err
}

func (r *Repository) LockImportedPosting(
	ctx context.Context,
	booksID int64,
	recordID uuid.UUID,
) (app.ImportedPostingState, error) {
	row, err := r.q.LockImportedPosting(
		ctx,
		LockImportedPostingParams{BooksID: booksID, ExternalRecordID: nullUUID(recordID)},
	)
	if err != nil {
		return app.ImportedPostingState{}, notFound(err)
	}

	p := app.ImportedPostingState{
		ID:           row.ID,
		AccountID:    row.AccountID,
		Status:       domain.PostingStatus(row.Status),
		StatementID:  row.StatementID.UUID,
		StatementDue: row.StatementDue,
	}
	if row.CardRole != nil {
		p.CardRole = *row.CardRole
	}

	return p, nil
}

func (r *Repository) SettleImportedPosting(
	ctx context.Context,
	booksID int64,
	postingID uuid.UUID,
	status domain.PostingStatus,
	statementID uuid.UUID,
) error {
	return r.q.SettleImportedPosting(
		ctx,
		SettleImportedPostingParams{
			BooksID:     booksID,
			ID:          postingID,
			Status:      string(status),
			StatementID: nullUUID(statementID),
		},
	)
}

func (r *Repository) ReleaseExternalRecord(
	ctx context.Context,
	booksID int64,
	recordID uuid.UUID,
) error {
	return r.q.ReleaseExternalRecord(
		ctx,
		ReleaseExternalRecordParams{BooksID: booksID, ExternalRecordID: nullUUID(recordID)},
	)
}

func (r *Repository) RecordPosting(
	ctx context.Context,
	booksID int64,
	recordID uuid.UUID,
) (uuid.UUID, uuid.UUID, error) {
	row, err := r.q.GetRecordPosting(
		ctx,
		GetRecordPostingParams{BooksID: booksID, ExternalRecordID: nullUUID(recordID)},
	)
	if err != nil {
		return uuid.Nil, uuid.Nil, notFound(err)
	}

	return row.TransactionID, row.InstallmentPlanID.UUID, nil
}

func (r *Repository) LockPlanInstallment(
	ctx context.Context,
	booksID int64,
	planID uuid.UUID,
	number int,
) (app.PlanInstallmentState, error) {
	row, err := r.q.LockPlanInstallment(
		ctx,
		LockPlanInstallmentParams{
			BooksID: booksID,
			PlanID:  planID,
			Number:  installmentNumber(&domain.InstallmentRef{Number: number}),
		},
	)
	if err != nil {
		return app.PlanInstallmentState{}, notFound(err)
	}

	return app.PlanInstallmentState{
		PostingID: row.ID, TransactionID: row.TransactionID, Amount: row.Amount,
		RecordID: row.ExternalRecordID.UUID, Reversed: row.Reversed != nil && *row.Reversed,
	}, nil
}

func (r *Repository) StatementByDueDate(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
	due time.Time,
) (domain.ReferenceMonth, error) {
	first, err := r.q.GetStatementByDueDate(
		ctx,
		GetStatementByDueDateParams{BooksID: booksID, AccountID: accountID, DueDate: due},
	)
	if err != nil {
		return domain.ReferenceMonth{}, notFound(err)
	}

	return domain.MonthOf(first), nil
}

func (r *Repository) ClearPendingPostings(
	ctx context.Context,
	booksID int64,
	txID, accountID uuid.UUID,
) error {
	return r.q.ClearPendingPostings(
		ctx,
		ClearPendingPostingsParams{BooksID: booksID, TransactionID: txID, AccountID: accountID},
	)
}

func (r *Repository) TransactionsByExternalRecords(
	ctx context.Context,
	booksID int64,
	recordIDs []uuid.UUID,
) (map[uuid.UUID]uuid.UUID, error) {
	rows, err := r.q.ListTransactionsByExternalRecords(
		ctx,
		ListTransactionsByExternalRecordsParams{BooksID: booksID, RecordIds: recordIDs},
	)
	if err != nil {
		return nil, err
	}

	out := make(map[uuid.UUID]uuid.UUID, len(rows))
	for _, row := range rows {
		out[row.ExternalRecordID] = row.TransactionID
	}

	return out, nil
}

func (r *Repository) LockAccountPostingLinks(
	ctx context.Context,
	booksID int64,
	txID, accountID uuid.UUID,
) ([]app.PostingLink, error) {
	rows, err := r.q.LockAccountPostingLinks(
		ctx,
		LockAccountPostingLinksParams{BooksID: booksID, TransactionID: txID, AccountID: accountID},
	)

	return mapAll(rows, func(row LockAccountPostingLinksRow) app.PostingLink {
		return app.PostingLink{
			PostingID: row.ID,
			RecordID:  row.ExternalRecordID.UUID,
			Voided:    row.Voided,
		}
	}), err
}

func (r *Repository) PairingCandidates(
	ctx context.Context,
	q app.PairingQuery,
) ([]uuid.UUID, error) {
	return r.q.PairingCandidates(ctx, PairingCandidatesParams{
		BooksID:          q.BooksID,
		TransactionID:    q.TransactionID,
		AccountID:        q.AccountID,
		Amount:           q.Amount,
		FromDate:         q.From,
		ToDate:           q.To,
		ExcludedAccounts: q.ExcludedAccounts,
	})
}

func (r *Repository) ImportCounterparts(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
	currency money.Currency,
	amount int64,
	from, to time.Time,
) ([]app.Counterpart, error) {
	rows, err := r.q.ImportCounterparts(ctx, ImportCounterpartsParams{
		BooksID:   booksID,
		FromDate:  from,
		ToDate:    to,
		AccountID: accountID,
		Currency:  string(currency),
		Amount:    amount,
	})
	if err != nil {
		return nil, err
	}

	out := mapAll(rows, func(row ImportCounterpartsRow) app.Counterpart {
		return app.Counterpart{
			TransactionID: row.TransactionID,
			AccountID:     row.AccountID,
			RecordID:      row.RecordID,
			CardPayment:   row.CardPayment,
		}
	})

	// A transaction with two qualifying postings is one counterpart; the rows are ordered by transaction.
	return slices.CompactFunc(
		out,
		func(a, b app.Counterpart) bool { return a.TransactionID == b.TransactionID },
	), nil
}

func (r *Repository) ClearRecordLinks(ctx context.Context, booksID int64, txID uuid.UUID) error {
	return r.q.ClearRecordLinks(ctx, ClearRecordLinksParams{BooksID: booksID, TransactionID: txID})
}

func (r *Repository) NoteCash(
	ctx context.Context,
	booksID int64,
	txID, accountID uuid.UUID,
) ([]app.UnlinkedPosting, error) {
	rows, err := r.q.ListNoteCash(ctx, ListNoteCashParams{
		BooksID:       booksID,
		AccountID:     accountID,
		TransactionID: txID,
	})

	return mapAll(rows, func(row ListNoteCashRow) app.UnlinkedPosting {
		return app.UnlinkedPosting{TransactionID: row.TransactionID, Amount: row.Amount}
	}), err
}

func (r *Repository) RecordPostingCount(
	ctx context.Context,
	booksID int64,
	recordID uuid.UUID,
) (int, error) {
	n, err := r.q.CountRecordPostings(ctx, CountRecordPostingsParams{
		BooksID:          booksID,
		ExternalRecordID: nullUUID(recordID),
	})

	return int(n), err
}

func (r *Repository) UnlinkedPostingsOf(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
	txIDs []uuid.UUID,
) ([]app.UnlinkedPosting, error) {
	rows, err := r.q.ListUnlinkedPostingsOf(ctx, ListUnlinkedPostingsOfParams{
		BooksID:        booksID,
		AccountID:      accountID,
		TransactionIds: txIDs,
	})

	return mapAll(rows, func(row ListUnlinkedPostingsOfRow) app.UnlinkedPosting {
		return app.UnlinkedPosting{TransactionID: row.TransactionID, Amount: row.Amount}
	}), err
}
