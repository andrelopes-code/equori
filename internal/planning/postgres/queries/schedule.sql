-- name: InsertSchedule :one
INSERT INTO
    planning_schedule (
        books_id,
        kind,
        account_id,
        counterpart_id,
        payee_id,
        description,
        currency,
        match_tolerance_bp,
        grace_days,
        match_window_days,
        generated_until,
        calendar,
        created_at,
        goal_id,
        brokerage_id
    )
VALUES
    (
        @books_id,
        @kind,
        @account_id,
        @counterpart_id,
        sqlc.narg (payee_id),
        @description,
        @currency,
        @match_tolerance_bp,
        @grace_days,
        @match_window_days,
        @generated_until,
        @calendar,
        @created_at,
        sqlc.narg (goal_id),
        sqlc.narg (brokerage_id)
    )
RETURNING
    *;

-- name: InsertTerms :exec
INSERT INTO
    planning_schedule_terms (
        books_id,
        schedule_id,
        effective_from,
        frequency,
        interval,
        day_of_month,
        weekday,
        ordinal,
        business_day_ordinal,
        adjustment,
        calendar,
        start,
        until,
        count,
        amount,
        first_sequence
    )
VALUES
    (
        @books_id,
        @schedule_id,
        @effective_from,
        @frequency,
        @interval,
        sqlc.narg (day_of_month),
        sqlc.narg (weekday),
        sqlc.narg (ordinal),
        sqlc.narg (business_day_ordinal),
        @adjustment,
        (
            SELECT
                calendar
            FROM
                planning_schedule
            WHERE
                books_id = @books_id
                AND id = @schedule_id
        ),
        @start,
        sqlc.narg (until),
        sqlc.narg (count),
        @amount,
        sqlc.narg (first_sequence)
    );

-- name: GetSchedule :one
SELECT
    *
FROM
    planning_schedule
WHERE
    books_id = @books_id
    AND id = @id;

-- name: LockSchedule :one
SELECT
    *
FROM
    planning_schedule
WHERE
    books_id = @books_id
    AND id = @id
FOR UPDATE;

-- name: UpdateScheduleMatching :one
UPDATE planning_schedule
SET
    match_tolerance_bp = @match_tolerance_bp,
    grace_days = @grace_days,
    match_window_days = @match_window_days
WHERE
    books_id = @books_id
    AND id = @id
RETURNING
    *;

-- name: UpdateScheduleBrokerage :one
UPDATE planning_schedule
SET
    brokerage_id = sqlc.narg (brokerage_id)
WHERE
    books_id = @books_id
    AND id = @id
RETURNING
    *;

-- name: UpdateScheduleDescription :one
UPDATE planning_schedule
SET
    description = @description
WHERE
    books_id = @books_id
    AND id = @id
RETURNING
    *;

-- name: DeleteTerms :exec
DELETE FROM planning_schedule_terms
WHERE
    books_id = @books_id
    AND schedule_id = @schedule_id
    AND effective_from = @effective_from;

-- name: MoveFirstTermsStart :exec
-- The first terms version starts where its rule starts (P7 amendment A198).
UPDATE planning_schedule_terms
SET
    effective_from = @new_start,
    start = @new_start
WHERE
    books_id = @books_id
    AND schedule_id = @schedule_id
    AND effective_from = @old_start;

-- name: ShiftTermsFirstSequence :exec
UPDATE planning_schedule_terms
SET
    first_sequence = first_sequence + @shift::int
WHERE
    books_id = @books_id
    AND schedule_id = @schedule_id
    AND first_sequence IS NOT NULL;

-- name: LiftOccurrenceSequences :exec
-- First half of a renumbering: (schedule_id, sequence) is unique, so the sequences leave the
-- range they will take before they move by shift.
UPDATE planning_occurrence
SET
    sequence = sequence + 1000000
WHERE
    books_id = @books_id
    AND schedule_id = @schedule_id;

-- name: LowerOccurrenceSequences :exec
UPDATE planning_occurrence
SET
    sequence = sequence - 1000000 + @shift::int
WHERE
    books_id = @books_id
    AND schedule_id = @schedule_id
    AND sequence >= 1000000;

-- name: ListSchedules :many
SELECT
    *
FROM
    planning_schedule
WHERE
    books_id = @books_id
    AND (
        sqlc.narg (after_id)::uuid IS NULL
        OR id > sqlc.narg (after_id)::uuid
    )
ORDER BY
    id
LIMIT
    @row_limit;

-- name: SchedulesOfBooks :many
SELECT
    *
FROM
    planning_schedule
WHERE
    books_id = @books_id
ORDER BY
    id;

-- name: ListTerms :many
SELECT
    *
FROM
    planning_schedule_terms
WHERE
    books_id = @books_id
    AND schedule_id = ANY (@schedule_ids::UUID[])
ORDER BY
    schedule_id,
    effective_from;

-- name: InsertPause :exec
INSERT INTO
    planning_schedule_pause (books_id, schedule_id, period)
VALUES
    (@books_id, @schedule_id, daterange (@from_date::date, @to_date::date, '[]'));

-- name: ListPauses :many
SELECT
    schedule_id,
    lower(period)::date AS from_date,
    (upper(period) - 1)::date AS to_date
FROM
    planning_schedule_pause
WHERE
    books_id = @books_id
    AND schedule_id = ANY (@schedule_ids::UUID[])
ORDER BY
    schedule_id,
    lower(period);

-- name: SetGeneratedUntil :exec
UPDATE planning_schedule
SET
    generated_until = @generated_until,
    updated_at = now()
WHERE
    books_id = @books_id
    AND id = @id;

-- name: ScheduleRefs :many
-- Every schedule across books: what a backfill of their history reads (P7 amendment A127).
SELECT
    books_id,
    id
FROM
    planning_schedule
ORDER BY
    books_id,
    id;

-- name: SchedulesBehind :many
-- A53: schedules whose occurrences stop before the horizon, across books.
SELECT
    books_id,
    id
FROM
    planning_schedule
WHERE
    generated_until < @horizon
    AND (
        ends_on IS NULL
        OR generated_until < ends_on
    )
ORDER BY
    books_id,
    id;

-- name: InsertOccurrences :exec
-- Generation is idempotent by (schedule_id, sequence) (P7 amendment A49).
INSERT INTO
    planning_occurrence (books_id, schedule_id, sequence, expected_on, expected_amount, state)
SELECT
    @books_id::bigint,
    @schedule_id::uuid,
    unnest(@sequences::INT[]),
    unnest(@dates::TEXT[])::date,
    unnest(@amounts::BIGINT[]),
    'expected'
ON CONFLICT (schedule_id, sequence) DO NOTHING;

-- name: ListOccurrences :many
SELECT
    *
FROM
    planning_occurrence
WHERE
    books_id = @books_id
    AND expected_on BETWEEN @from_date AND @to_date
    AND (
        sqlc.narg (schedule_id)::uuid IS NULL
        OR schedule_id = sqlc.narg (schedule_id)::uuid
    )
ORDER BY
    expected_on,
    schedule_id,
    sequence;

-- name: ListOccurrencesOfTransaction :many
SELECT
    *
FROM
    planning_occurrence
WHERE
    books_id = @books_id
    AND transaction_id = @transaction_id
ORDER BY
    expected_on,
    schedule_id,
    sequence;

-- name: SetEndsOn :exec
UPDATE planning_schedule
SET
    ends_on = @ends_on,
    updated_at = now()
WHERE
    books_id = @books_id
    AND id = @id;
