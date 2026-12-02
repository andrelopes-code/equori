-- name: SaveBillingRule :one
-- A version for a month that already has one replaces it (I08).
INSERT INTO
    ledger_billing_cycle_rule (
        books_id,
        account_id,
        effective_from,
        closing_day,
        due_day,
        closing_day_assignment,
        due_date_adjustment,
        calendar,
        closing_mode,
        closing_days_before_due,
        closing_adjustment
    )
VALUES
    (
        @books_id,
        @account_id,
        @effective_from,
        sqlc.narg (closing_day),
        @due_day,
        @closing_day_assignment,
        @due_date_adjustment,
        @calendar,
        @closing_mode,
        sqlc.narg (closing_days_before_due),
        @closing_adjustment
    )
ON CONFLICT (account_id, effective_from) DO UPDATE
SET
    closing_day = EXCLUDED.closing_day,
    due_day = EXCLUDED.due_day,
    closing_day_assignment = EXCLUDED.closing_day_assignment,
    due_date_adjustment = EXCLUDED.due_date_adjustment,
    calendar = EXCLUDED.calendar,
    closing_mode = EXCLUDED.closing_mode,
    closing_days_before_due = EXCLUDED.closing_days_before_due,
    closing_adjustment = EXCLUDED.closing_adjustment
WHERE
    ledger_billing_cycle_rule.books_id = EXCLUDED.books_id
RETURNING
    *;

-- name: ListBillingRules :many
SELECT
    *
FROM
    ledger_billing_cycle_rule
WHERE
    books_id = $1
    AND account_id = $2
ORDER BY
    effective_from;

-- name: InsertCreditLimit :one
INSERT INTO
    ledger_credit_limit (books_id, account_id, effective_from, amount)
VALUES
    ($1, $2, $3, $4)
ON CONFLICT (account_id, effective_from) DO UPDATE
SET
    amount = EXCLUDED.amount
WHERE
    ledger_credit_limit.books_id = EXCLUDED.books_id
RETURNING
    *;

-- name: ListCreditLimits :many
SELECT
    *
FROM
    ledger_credit_limit
WHERE
    books_id = $1
    AND account_id = $2
ORDER BY
    effective_from;

-- name: InsertCard :one
INSERT INTO
    ledger_card (books_id, account_id, holder, last_four, virtual, foreign_charge_bp, network)
VALUES
    (
        @books_id,
        @account_id,
        @holder,
        @last_four,
        @virtual,
        @foreign_charge_bp,
        sqlc.narg (network)
    )
RETURNING
    *;

-- name: ListCards :many
SELECT
    *
FROM
    ledger_card
WHERE
    books_id = $1
    AND account_id = $2
ORDER BY
    created_at,
    id;

-- name: UpdateCard :one
UPDATE ledger_card
SET
    holder = coalesce(sqlc.narg (holder), holder),
    last_four = coalesce(sqlc.narg (last_four), last_four),
    active = coalesce(sqlc.narg (active), active),
    network = CASE
        WHEN sqlc.narg (network)::text IS NULL THEN network
        ELSE nullif(sqlc.narg (network)::text, '')
    END
WHERE
    books_id = @books_id
    AND id = @id
RETURNING
    *;

-- name: DeleteCard :execrows
DELETE FROM ledger_card
WHERE
    books_id = @books_id
    AND id = @id;

-- name: EnsureStatement :one
WITH
    inserted AS (
        INSERT INTO
            ledger_statement (books_id, account_id, reference_month, closing_date, due_date)
        VALUES
            (@books_id, @account_id, @reference_month, @closing_date, @due_date)
        ON CONFLICT (account_id, reference_month) DO NOTHING
        RETURNING
            id
    )
SELECT
    id
FROM
    inserted
UNION ALL
SELECT
    id
FROM
    ledger_statement
WHERE
    account_id = @account_id
    AND reference_month = @reference_month
LIMIT
    1;

-- name: ListStatements :many
SELECT
    s.*,
    EXISTS (
        SELECT
            1
        FROM
            ledger_reconciliation r
        WHERE
            r.statement_id = s.id
    ) AS reconciled
FROM
    ledger_statement s
WHERE
    s.books_id = $1
    AND s.account_id = $2
ORDER BY
    s.reference_month;

-- name: ListStatementLines :many
SELECT
    p.statement_id,
    p.card_role,
    p.amount,
    p.booked_on,
    (p.external_record_id IS NOT NULL)::boolean AS confirmed
FROM
    ledger_posting p
WHERE
    p.books_id = $1
    AND p.account_id = $2
    AND NOT p.voided
    AND p.statement_id IS NOT NULL;

-- name: GetStatement :one
SELECT
    *
FROM
    ledger_statement
WHERE
    books_id = $1
    AND id = $2;

-- name: ListStatementPostings :many
SELECT
    p.transaction_id,
    t.date,
    t.description,
    t.payee_id,
    p.card_role,
    p.amount,
    p.installment_plan_id,
    p.installment_number,
    p.installment_count,
    p.statement_basis,
    -- The accounts on the other side of the transaction, in posting order: its categories.
    array(
        SELECT
            o.account_id
        FROM
            ledger_posting o
        WHERE
            o.books_id = p.books_id
            AND o.transaction_id = p.transaction_id
            AND o.account_id <> p.account_id
            AND NOT o.voided
        ORDER BY
            o.position
    )::UUID[] AS counter_account_ids
FROM
    ledger_posting p
    JOIN ledger_transaction t ON t.id = p.transaction_id
WHERE
    p.books_id = $1
    AND p.statement_id = $2
    AND NOT p.voided
ORDER BY
    t.date,
    t.id,
    p.position;

-- name: InsertInstallmentPlan :exec
INSERT INTO
    ledger_installment_plan (
        id,
        books_id,
        account_id,
        origin_transaction_id,
        plan_kind,
        installment_count,
        principal,
        interest,
        first_statement_id
    )
VALUES
    (
        @id,
        @books_id,
        @account_id,
        @origin_transaction_id,
        @plan_kind,
        @installment_count,
        @principal,
        @interest,
        @first_statement_id
    );

-- name: GetSystemAccount :one
SELECT
    *
FROM
    ledger_account
WHERE
    books_id = $1
    AND system_role = $2;

-- name: UpdateStatementDates :exec
UPDATE ledger_statement
SET
    closing_date = @closing_date,
    due_date = @due_date
WHERE
    id = @id;

-- name: CommittedInstallments :one
-- A135: the installment charges and anticipation charges (o is their purchase) of statement M,
-- less the installments a cancellation or an anticipation credited on M, when M closes after
-- closing_after. PriorInstallments repeats this filter.
SELECT
    coalesce(- sum(p.amount), 0)::bigint
FROM
    ledger_posting p
    JOIN ledger_statement s ON s.id = p.statement_id
    LEFT JOIN ledger_link a ON a.books_id = p.books_id
    AND a.from_transaction_id = p.transaction_id
    AND a.link_type = 'anticipation_of'
    JOIN ledger_transaction o ON o.books_id = p.books_id
    AND o.id = coalesce(a.to_transaction_id, p.transaction_id)
WHERE
    p.books_id = @books_id
    AND p.account_id = @account_id
    AND NOT p.voided
    AND p.card_role = 'charge'
    AND (
        p.installment_plan_id IS NOT NULL
        OR a.to_transaction_id IS NOT NULL
    )
    AND s.reference_month = @reference_month
    AND NOT EXISTS (
        SELECT
            1
        FROM
            ledger_link l
            JOIN ledger_transaction t ON t.books_id = l.books_id
            AND t.id = l.from_transaction_id
            AND t.voided_at IS NULL
            JOIN ledger_posting c ON c.books_id = l.books_id
            AND c.transaction_id = t.id
            AND c.card_role = 'credit'
            AND NOT c.voided
            AND c.statement_id = p.statement_id
        WHERE
            l.books_id = p.books_id
            AND l.to_transaction_id = o.id
            AND (
                l.link_type = 'cancellation_of'
                OR (
                    l.link_type = 'anticipation_of'
                    AND a.to_transaction_id IS NULL
                )
            )
    )
    AND s.closing_date > @closing_after;

-- name: PriorInstallments :many
-- Budget plan amendment A129: installments billed on statement M of purchases booked before M,
-- which the accrual view counted in an earlier month, one row per charge. The filter is
-- CommittedInstallments'. An anticipation's charge has no installment number.
SELECT
    o.id AS transaction_id,
    o.description,
    p.installment_number,
    pl.installment_count,
    (- p.amount)::bigint AS amount
FROM
    ledger_posting p
    JOIN ledger_statement s ON s.id = p.statement_id
    LEFT JOIN ledger_link a ON a.books_id = p.books_id
    AND a.from_transaction_id = p.transaction_id
    AND a.link_type = 'anticipation_of'
    JOIN ledger_transaction o ON o.books_id = p.books_id
    AND o.id = coalesce(a.to_transaction_id, p.transaction_id)
    JOIN ledger_installment_plan pl ON pl.books_id = o.books_id
    AND pl.origin_transaction_id = o.id
WHERE
    p.books_id = @books_id
    AND p.account_id = @account_id
    AND NOT p.voided
    AND p.card_role = 'charge'
    AND (
        p.installment_plan_id IS NOT NULL
        OR a.to_transaction_id IS NOT NULL
    )
    AND s.reference_month = @reference_month
    AND NOT EXISTS (
        SELECT
            1
        FROM
            ledger_link l
            JOIN ledger_transaction t ON t.books_id = l.books_id
            AND t.id = l.from_transaction_id
            AND t.voided_at IS NULL
            JOIN ledger_posting c ON c.books_id = l.books_id
            AND c.transaction_id = t.id
            AND c.card_role = 'credit'
            AND NOT c.voided
            AND c.statement_id = p.statement_id
        WHERE
            l.books_id = p.books_id
            AND l.to_transaction_id = o.id
            AND (
                l.link_type = 'cancellation_of'
                OR (
                    l.link_type = 'anticipation_of'
                    AND a.to_transaction_id IS NULL
                )
            )
    )
    AND o.date < @reference_month
ORDER BY
    o.date,
    o.id,
    p.installment_number;

-- name: SetStatementFinanced :exec
UPDATE ledger_statement
SET
    financed_by_plan_id = @plan_id
WHERE
    id = @id;

-- name: GetPlan :one
SELECT
    *
FROM
    ledger_installment_plan
WHERE
    books_id = $1
    AND id = $2;

-- name: ListPlanInstallments :many
SELECT
    p.installment_number,
    p.amount,
    s.reference_month,
    s.closing_date
FROM
    ledger_posting p
    JOIN ledger_statement s ON s.books_id = p.books_id
    AND s.id = p.statement_id
WHERE
    p.books_id = $1
    AND p.installment_plan_id = $2
    AND NOT p.voided
    AND p.card_role = 'charge'
ORDER BY
    p.installment_number;

-- name: PlanState :one
SELECT
    EXISTS (
        SELECT
            1
        FROM
            ledger_link l
            JOIN ledger_transaction t ON t.books_id = l.books_id
            AND t.id = l.from_transaction_id
        WHERE
            l.books_id = @books_id
            AND l.to_transaction_id = @origin_id
            AND l.link_type = 'cancellation_of'
            AND t.voided_at IS NULL
    ) AS cancelled,
    EXISTS (
        SELECT
            1
        FROM
            ledger_link l
            JOIN ledger_transaction t ON t.books_id = l.books_id
            AND t.id = l.from_transaction_id
        WHERE
            l.books_id = @books_id
            AND l.to_transaction_id = @origin_id
            AND l.link_type = 'anticipation_of'
            AND t.voided_at IS NULL
    ) AS anticipated;

-- name: AnticipatedReferences :many
SELECT DISTINCT
    s.reference_month
FROM
    ledger_link l
    JOIN ledger_transaction t ON t.books_id = l.books_id
    AND t.id = l.from_transaction_id
    AND t.voided_at IS NULL
    JOIN ledger_posting p ON p.books_id = l.books_id
    AND p.transaction_id = t.id
    AND p.card_role = 'credit'
    AND NOT p.voided
    JOIN ledger_statement s ON s.books_id = l.books_id
    AND s.id = p.statement_id
WHERE
    l.books_id = @books_id
    AND l.to_transaction_id = @origin_id
    AND l.link_type = 'anticipation_of';

-- name: ListAnticipationCharges :many
-- A135: what non-voided anticipations of the origin purchase charged, by statement.
SELECT
    p.amount,
    s.reference_month,
    s.closing_date
FROM
    ledger_link l
    JOIN ledger_transaction t ON t.books_id = l.books_id
    AND t.id = l.from_transaction_id
    AND t.voided_at IS NULL
    JOIN ledger_posting p ON p.books_id = l.books_id
    AND p.transaction_id = t.id
    AND p.card_role = 'charge'
    AND NOT p.voided
    JOIN ledger_statement s ON s.books_id = l.books_id
    AND s.id = p.statement_id
WHERE
    l.books_id = @books_id
    AND l.to_transaction_id = @origin_id
    AND l.link_type = 'anticipation_of'
ORDER BY
    s.reference_month,
    p.id;

-- name: AnticipationDiscount :one
-- A135: the discount non-voided anticipations of the origin purchase granted, positive.
SELECT
    coalesce(- sum(p.amount), 0)::bigint
FROM
    ledger_link l
    JOIN ledger_transaction t ON t.books_id = l.books_id
    AND t.id = l.from_transaction_id
    AND t.voided_at IS NULL
    JOIN ledger_posting p ON p.books_id = l.books_id
    AND p.transaction_id = t.id
    AND NOT p.voided
    JOIN ledger_account a ON a.books_id = l.books_id
    AND a.id = p.account_id
    AND a.system_role = 'discounts'
WHERE
    l.books_id = @books_id
    AND l.to_transaction_id = @origin_id
    AND l.link_type = 'anticipation_of';

-- name: RefundedTotal :one
SELECT
    coalesce(sum(p.amount), 0)::bigint
FROM
    ledger_link l
    JOIN ledger_posting p ON p.books_id = l.books_id
    AND p.transaction_id = l.from_transaction_id
WHERE
    l.books_id = $1
    AND l.to_transaction_id = $2
    AND l.link_type IN ('refund_of', 'cancellation_of', 'chargeback_of')
    AND p.card_role = 'credit'
    AND NOT p.voided;

-- name: InsertDispute :one
INSERT INTO
    ledger_dispute (books_id, transaction_id, opened_on)
VALUES
    ($1, $2, $3)
RETURNING
    *;

-- name: ListDisputes :many
SELECT
    *
FROM
    ledger_dispute
WHERE
    books_id = $1
    AND transaction_id = $2
ORDER BY
    opened_on,
    id;

-- name: GetDisputeForUpdate :one
SELECT
    *
FROM
    ledger_dispute
WHERE
    books_id = $1
    AND id = $2
FOR UPDATE;

-- name: ResolveDispute :one
UPDATE ledger_dispute
SET
    resolved_on = @resolved_on,
    outcome = @outcome,
    refund_transaction_id = sqlc.narg (refund_transaction_id)
WHERE
    id = @id
RETURNING
    *;

-- name: GetStatementByDueDate :one
SELECT
    reference_month
FROM
    ledger_statement
WHERE
    books_id = @books_id
    AND account_id = @account_id
    AND due_date = @due_date;

-- name: LockPlanInstallment :one
-- P6 A40: installment k of a plan and whether the purchase was voided, refunded or cancelled.
SELECT
    p.id,
    p.amount,
    p.external_record_id,
    p.transaction_id,
    (
        t.voided_at IS NOT NULL
        OR EXISTS (
            SELECT
                1
            FROM
                ledger_link l
            WHERE
                l.books_id = t.books_id
                AND l.to_transaction_id = t.id
                AND l.link_type IN ('refund_of', 'cancellation_of')
        )
    ) AS reversed
FROM
    ledger_installment_plan pl
    JOIN ledger_posting p ON p.installment_plan_id = pl.id
    AND p.installment_number = @number
    AND p.card_role = 'charge'
    JOIN ledger_transaction t ON t.id = p.transaction_id
WHERE
    pl.books_id = @books_id
    AND pl.id = @plan_id
FOR UPDATE OF
    p;
