-- +goose Up
-- A273 NM8: a line with nothing to link near trades it may pay waits for review.
ALTER TABLE ingestion_external_record
    DROP CONSTRAINT ingestion_external_record_review_reason_check,
    ADD CONSTRAINT ingestion_external_record_review_reason_check
    CHECK (review_reason IN ('ambiguous', 'probable', 'changed', 'repeated', 'group', 'reserve', 'duplicate', 'transfer', 'reconciled', 'yield', 'reserve_release', 'unlinked_trades'));

-- +goose Down
UPDATE ingestion_external_record
SET review_reason = 'probable'
WHERE review_reason = 'unlinked_trades';

ALTER TABLE ingestion_external_record
    DROP CONSTRAINT ingestion_external_record_review_reason_check,
    ADD CONSTRAINT ingestion_external_record_review_reason_check
    CHECK (review_reason IN ('ambiguous', 'probable', 'changed', 'repeated', 'group', 'reserve', 'duplicate', 'transfer', 'reconciled', 'yield', 'reserve_release'));
