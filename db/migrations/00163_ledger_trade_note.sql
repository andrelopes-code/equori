-- +goose Up
-- A273 NM1, NM2: the trades of one brokerage note share one note id, so one bank line confirms
-- them together. A note records its orders in one database transaction (A228 IO20), so its
-- trades share created_at; trades of separate requests never do.
ALTER TABLE ledger_trade ADD COLUMN note_id uuid;
CREATE INDEX ledger_trade_note_idx ON ledger_trade (books_id, note_id) WHERE note_id IS NOT NULL;

-- backfill:start
WITH groups AS (
    SELECT
        tr.transaction_id,
        count(*) OVER w AS n,
        first_value(tr.transaction_id) OVER w AS head
    FROM
        ledger_trade tr
        JOIN ledger_transaction t ON t.books_id = tr.books_id
        AND t.id = tr.transaction_id
    WHERE
        tr.side IN ('buy', 'sell')
    WINDOW w AS (
        PARTITION BY tr.books_id, t.created_at, t.date, tr.cash_account_id
        ORDER BY tr.transaction_id
        ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
    )
)
UPDATE ledger_trade tr
SET
    note_id = g.head
FROM
    groups g
WHERE
    tr.transaction_id = g.transaction_id
    AND g.n > 1;
-- backfill:end

-- +goose Down
DROP INDEX ledger_trade_note_idx;
ALTER TABLE ledger_trade DROP COLUMN note_id;
