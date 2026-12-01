package postgres_test

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5"

	"github.com/andrelopes-code/equori/internal/platform/postgres"
	"github.com/andrelopes-code/equori/internal/platform/postgres/pgtest"
)

// ADR 041 R2: a dry run keeps nothing, checks the deferred constraints before the rollback, and
// turns each nested transaction into a savepoint.
func TestDryRun(t *testing.T) {
	t.Parallel()
	pool := pgtest.Empty(t)
	ctx := t.Context()

	_, err := pool.Exec(ctx, `
		CREATE TABLE parent (id int PRIMARY KEY);
		CREATE TABLE child (
			parent_id int REFERENCES parent DEFERRABLE INITIALLY DEFERRED
		)`)
	if err != nil {
		t.Fatal(err)
	}

	err = postgres.DryRun(ctx, pool, func(tx pgx.Tx) error {
		return pgx.BeginFunc(ctx, tx, func(nested pgx.Tx) error {
			_, err := nested.Exec(ctx, "INSERT INTO parent VALUES (1)")
			return err
		})
	})
	if err != nil {
		t.Fatalf("dry run: %v", err)
	}

	var n int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM parent").Scan(&n); err != nil || n != 0 {
		t.Fatalf("rows kept = %d, %v", n, err)
	}

	err = postgres.DryRun(ctx, pool, func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, "INSERT INTO child VALUES (9)")
		return err
	})
	if err == nil {
		t.Error("a deferred foreign key violation passed the dry run")
	}

	canceled, cancel := context.WithCancel(ctx)
	cancel()

	if err := postgres.DryRun(canceled, pool, func(pgx.Tx) error { return nil }); err == nil {
		t.Error("a canceled context began a dry run")
	}
}
