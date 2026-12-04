-- +goose Up
-- Schedule brokerage A278 (docs/specs/2026-12-04-schedule-brokerage-design.md): a savings
-- schedule may name the brokerage it funds. No foreign key, as account_id and counterpart_id: the
-- account belongs to the ledger module.
ALTER TABLE planning_schedule
    ADD COLUMN brokerage_id uuid NULL;

-- +goose Down
ALTER TABLE planning_schedule
    DROP COLUMN brokerage_id;
