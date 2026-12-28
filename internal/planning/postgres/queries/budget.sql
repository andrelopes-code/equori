-- name: InsertBudget :one
INSERT INTO
    planning_budget (books_id, category_account_id, rollover, currency)
VALUES
    (@books_id, @category_account_id, @rollover, @currency)
RETURNING
    *;

-- name: InsertBudgetAmount :exec
INSERT INTO
    planning_budget_amount (books_id, budget_id, effective_from, amount, ended)
VALUES
    (@books_id, @budget_id, @effective_from, @amount, @ended);

-- name: GetBudget :one
SELECT
    *
FROM
    planning_budget
WHERE
    books_id = @books_id
    AND id = @id;

-- name: ListBudgets :many
SELECT
    *
FROM
    planning_budget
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

-- name: ListBudgetAmounts :many
SELECT
    *
FROM
    planning_budget_amount
WHERE
    books_id = @books_id
    AND budget_id = ANY (@budget_ids::UUID[])
ORDER BY
    budget_id,
    effective_from;

-- name: LockBudget :one
SELECT
    *
FROM
    planning_budget
WHERE
    books_id = @books_id
    AND id = @id
FOR UPDATE;

-- name: DeleteBudget :execrows
-- S144: the amounts go with the budget (ON DELETE CASCADE).
DELETE FROM planning_budget
WHERE
    books_id = @books_id
    AND id = @id;

-- name: UpsertBudgetAmount :exec
-- A130, BC1: an amount replaces the version of its month, an end included (budget end E10).
INSERT INTO
    planning_budget_amount (books_id, budget_id, effective_from, amount, ended)
VALUES
    (@books_id, @budget_id, @effective_from, @amount, @ended)
ON CONFLICT (budget_id, effective_from) DO UPDATE
SET
    amount = EXCLUDED.amount,
    ended = EXCLUDED.ended;

-- name: DeleteBudgetAmountsFrom :exec
-- Budget end E7: an end removes the version of its month and the later ones.
DELETE FROM planning_budget_amount
WHERE
    books_id = @books_id
    AND budget_id = @budget_id
    AND effective_from >= @effective_from;

-- name: ListAllBudgets :many
SELECT
    *
FROM
    planning_budget
WHERE
    books_id = @books_id
ORDER BY
    id;
