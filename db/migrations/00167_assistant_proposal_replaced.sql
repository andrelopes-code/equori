-- +goose Up
-- Spec 2026-12-04 PR4: a proposal of an earlier turn that a later proposal corrects is replaced.
ALTER TABLE assistant_proposal
    ADD COLUMN replaced_by uuid REFERENCES assistant_proposal (id) ON DELETE CASCADE;

ALTER TABLE assistant_proposal DROP CONSTRAINT assistant_proposal_status_check;
ALTER TABLE assistant_proposal ADD CONSTRAINT assistant_proposal_status_check
    CHECK (status IN ('pending', 'executing', 'executed', 'failed', 'rejected', 'stale', 'discarded', 'waiting', 'blocked', 'replaced'));

-- +goose Down
DELETE FROM assistant_proposal WHERE status = 'replaced';

ALTER TABLE assistant_proposal DROP CONSTRAINT assistant_proposal_status_check;
ALTER TABLE assistant_proposal ADD CONSTRAINT assistant_proposal_status_check
    CHECK (status IN ('pending', 'executing', 'executed', 'failed', 'rejected', 'stale', 'discarded', 'waiting', 'blocked'));

ALTER TABLE assistant_proposal DROP COLUMN replaced_by;
