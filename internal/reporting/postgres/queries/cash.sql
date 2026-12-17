-- name: CashCardLines :many
-- Charge and credit postings of the book's cards by card and statement; base marks a card in
-- the base currency (CV1, CV6). A line of an installment plan carries the date of its purchase.
SELECT
    p.id,
    p.transaction_id,
    p.account_id AS card_id,
    p.amount,
    p.card_role,
    s.id AS statement_id,
    s.reference_month,
    (a.instrument = st.base_currency)::boolean AS base,
    o.date AS plan_purchase_date,
    EXISTS (
        SELECT
            1
        FROM
            ledger_link l
        WHERE
            l.books_id = p.books_id
            AND l.from_transaction_id = p.transaction_id
            AND l.link_type = 'anticipation_of'
    )::boolean AS anticipation
FROM
    ledger_posting p
    JOIN ledger_account a ON a.id = p.account_id
    JOIN ledger_settings st ON st.books_id = p.books_id
    JOIN ledger_statement s ON s.id = p.statement_id
    LEFT JOIN ledger_installment_plan ip ON ip.id = p.installment_plan_id
    LEFT JOIN ledger_transaction o ON o.id = ip.origin_transaction_id
WHERE
    p.books_id = @books_id
    AND NOT p.voided
    AND a.kind = 'credit_card'
    AND p.card_role IN ('charge', 'credit')
ORDER BY
    p.account_id,
    s.reference_month,
    p.id;

-- name: CashPayments :many
-- CV4: payments of the book's cards in the base currency up to a date, in the order they apply.
-- financing marks the payment of a transaction that created a financing plan (CV7).
SELECT
    p.id,
    p.transaction_id,
    p.account_id AS card_id,
    p.booked_on,
    p.amount,
    EXISTS (
        SELECT
            1
        FROM
            ledger_installment_plan ip
        WHERE
            ip.books_id = p.books_id
            AND ip.origin_transaction_id = p.transaction_id
            AND ip.plan_kind = 'financing'
    )::boolean AS financing
FROM
    ledger_posting p
    JOIN ledger_account a ON a.id = p.account_id
    JOIN ledger_settings st ON st.books_id = p.books_id
WHERE
    p.books_id = @books_id
    AND NOT p.voided
    AND a.kind = 'credit_card'
    AND a.instrument = st.base_currency
    AND p.card_role = 'payment'
    AND p.booked_on <= @to_date::date
ORDER BY
    p.account_id,
    p.booked_on,
    p.id;

-- name: CashCategoryPostings :many
SELECT
    p.transaction_id,
    p.account_id,
    p.amount
FROM
    ledger_posting p
    JOIN ledger_account a ON a.id = p.account_id
WHERE
    p.books_id = @books_id
    AND NOT p.voided
    AND a.account_class IN ('expense', 'income')
    AND p.transaction_id = ANY (@transaction_ids::UUID[])
ORDER BY
    p.transaction_id,
    p.account_id;

-- name: CashOrigins :many
-- CV2: the purchase whose plan a transaction anticipates or cancels.
SELECT
    from_transaction_id,
    to_transaction_id
FROM
    ledger_link
WHERE
    books_id = @books_id
    AND link_type IN ('anticipation_of', 'cancellation_of')
    AND from_transaction_id = ANY (@transaction_ids::UUID[]);

-- name: CashOffCardTotals :many
-- CV1: category postings in [from, to] of transactions without a card line, per category;
-- CV11: a transaction without an asset or liability posting moves no money and is left out.
SELECT
    p.account_id,
    sum(p.amount)::bigint AS total
FROM
    ledger_posting p
    JOIN ledger_account a ON a.id = p.account_id
WHERE
    p.books_id = @books_id
    AND NOT p.voided
    AND a.account_class IN ('expense', 'income')
    AND p.booked_on BETWEEN @from_date::date AND @to_date::date
    AND NOT EXISTS (
        SELECT
            1
        FROM
            ledger_posting q
            JOIN ledger_account qa ON qa.id = q.account_id
            JOIN ledger_settings st ON st.books_id = q.books_id
        WHERE
            q.transaction_id = p.transaction_id
            AND q.books_id = p.books_id
            AND NOT q.voided
            AND qa.kind = 'credit_card'
            AND qa.instrument = st.base_currency
            AND q.card_role IN ('charge', 'credit')
    )
    AND EXISTS (
        SELECT
            1
        FROM
            ledger_posting m
            JOIN ledger_account ma ON ma.id = m.account_id
        WHERE
            m.transaction_id = p.transaction_id
            AND m.books_id = p.books_id
            AND NOT m.voided
            AND ma.account_class IN ('asset', 'liability')
    )
GROUP BY
    p.account_id;

-- name: CashOffCardMonthTotals :many
-- CV1 per month: category postings in [from, to] of transactions without a card line;
-- CV11: a transaction without an asset or liability posting moves no money and is left out.
SELECT
    date_trunc('month', p.booked_on)::date AS MONTH,
    p.account_id,
    sum(p.amount)::bigint AS total
FROM
    ledger_posting p
    JOIN ledger_account a ON a.id = p.account_id
WHERE
    p.books_id = @books_id
    AND NOT p.voided
    AND a.account_class IN ('expense', 'income')
    AND p.booked_on BETWEEN @from_date::date AND @to_date::date
    AND NOT EXISTS (
        SELECT
            1
        FROM
            ledger_posting q
            JOIN ledger_account qa ON qa.id = q.account_id
            JOIN ledger_settings st ON st.books_id = q.books_id
        WHERE
            q.transaction_id = p.transaction_id
            AND q.books_id = p.books_id
            AND NOT q.voided
            AND qa.kind = 'credit_card'
            AND qa.instrument = st.base_currency
            AND q.card_role IN ('charge', 'credit')
    )
    AND EXISTS (
        SELECT
            1
        FROM
            ledger_posting m
            JOIN ledger_account ma ON ma.id = m.account_id
        WHERE
            m.transaction_id = p.transaction_id
            AND m.books_id = p.books_id
            AND NOT m.voided
            AND ma.account_class IN ('asset', 'liability')
    )
GROUP BY
    1,
    p.account_id;

-- name: AnalyticsStatements :many
-- The card's statements with the closing of the one before each, newest first.
SELECT
    s.id,
    s.account_id,
    s.reference_month,
    s.closing_date,
    a.instrument,
    coalesce(
        lag(s.closing_date) OVER (
            ORDER BY
                s.reference_month
        ),
        '1900-01-01'
    )::date AS previous_closing
FROM
    ledger_statement s
    JOIN ledger_account a ON a.id = s.account_id
WHERE
    s.books_id = @books_id
    AND s.account_id = @card_id
    AND a.kind = 'credit_card'
ORDER BY
    s.reference_month DESC;

-- name: StatementCard :one
SELECT
    s.account_id
FROM
    ledger_statement s
WHERE
    s.books_id = @books_id
    AND s.id = @id;

-- name: ChargeCategories :many
-- The system categories interest, taxes and fees with their descendants.
WITH RECURSIVE
    c AS (
        SELECT
            r.id
        FROM
            ledger_account r
        WHERE
            r.books_id = @books_id
            AND r.system_role IN ('interest', 'taxes', 'fees')
        UNION ALL
        SELECT
            a.id
        FROM
            ledger_account a
            JOIN c ON a.parent_id = c.id
        WHERE
            a.books_id = @books_id
    )
SELECT
    id
FROM
    c;

-- name: CardInstrument :one
SELECT
    instrument
FROM
    ledger_account
WHERE
    books_id = @books_id
    AND id = @id
    AND kind = 'credit_card';
