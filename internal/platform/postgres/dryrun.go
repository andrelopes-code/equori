package postgres

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// DryRun runs fn in a transaction of db that is rolled back. The deferred constraints are
// checked before the rollback, so fn fails as a commit would (ADR 041 R2). A transaction fn
// begins on tx is a savepoint.
func DryRun(
	ctx context.Context,
	db interface {
		Begin(ctx context.Context) (pgx.Tx, error)
	},
	fn func(tx pgx.Tx) error,
) error {
	tx, err := db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin dry run: %w", err)
	}

	defer func() { _ = tx.Rollback(context.WithoutCancel(ctx)) }()

	if err := fn(tx); err != nil {
		return err
	}

	if _, err := tx.Exec(ctx, "SET CONSTRAINTS ALL IMMEDIATE"); err != nil {
		return fmt.Errorf("check deferred constraints: %w", err)
	}

	return nil
}
