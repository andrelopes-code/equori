-- +goose Up
-- A273 NM4 (I07 as amended): an external record confirms one or more postings of one account,
-- as the bank line of a brokerage note confirms the cash posting of each of its trades.
DROP INDEX ledger_posting_external_record_idx;
CREATE INDEX ledger_posting_external_record_idx
    ON ledger_posting (books_id, external_record_id) WHERE external_record_id IS NOT NULL;

-- +goose StatementBegin
CREATE FUNCTION ledger_posting_record_one_account() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM ledger_posting p
        WHERE p.books_id = NEW.books_id
          AND p.external_record_id = NEW.external_record_id
          AND p.account_id <> NEW.account_id
          AND p.id <> NEW.id
    ) THEN
        RAISE EXCEPTION 'an external record confirms postings of one account (I07)'
            USING ERRCODE = 'check_violation',
                  CONSTRAINT = 'ledger_posting_record_one_account';
    END IF;

    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER ledger_posting_record_one_account
    BEFORE INSERT OR UPDATE OF external_record_id, account_id ON ledger_posting
    FOR EACH ROW
    WHEN (NEW.external_record_id IS NOT NULL)
    EXECUTE FUNCTION ledger_posting_record_one_account();

-- +goose Down
DROP TRIGGER ledger_posting_record_one_account ON ledger_posting;
DROP FUNCTION ledger_posting_record_one_account();
DROP INDEX ledger_posting_external_record_idx;
CREATE UNIQUE INDEX ledger_posting_external_record_idx
    ON ledger_posting (books_id, external_record_id) WHERE external_record_id IS NOT NULL;
