-- +goose Up
-- A274 TC1: a trade recorded before its brokerage note waits for its costs.
ALTER TABLE ledger_trade ADD COLUMN costs_pending boolean NOT NULL DEFAULT false;
ALTER TABLE ledger_trade ADD CONSTRAINT ledger_trade_costs_pending_side
    CHECK (NOT costs_pending OR side IN ('buy', 'sell'));
CREATE INDEX ledger_trade_costs_pending_idx ON ledger_trade (books_id) WHERE costs_pending;

-- +goose Down
DROP INDEX ledger_trade_costs_pending_idx;
ALTER TABLE ledger_trade DROP CONSTRAINT ledger_trade_costs_pending_side;
ALTER TABLE ledger_trade DROP COLUMN costs_pending;
