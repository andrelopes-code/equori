# A statement's page

A statement's page opened with its bill as one equation (previous balance plus purchases minus credits minus payments equals the total) that wrapped at any point on a phone and left its operators on lines of their own, two sentences of terms a reader did not know ("Institution: … (difference R$ 0,00)", "Open: … What the payments after closing have not covered"), and the share that waits for the bank as a lone card across the page. On a phone its lines carried no category, a raw description as their title and a menu on every row. The page now answers first what the statement is worth and what is still owed, keeps the arithmetic as an explained receipt, and draws its lines as the transactions destination does.

No mock: the owner asked for the change directly (2026-12-01). It amends the bill line of A89 and CA2, CA3 (spec 2026-11-21-mobile-statement) as below.

## Rules

| ID | Rule |
|---|---|
| SD1 | The figures of the statement are peers in one `FigureGrid` (`statement.figures`): the total, what is still owed, the institution's total when known, and what waits for the bank when anything does (A170). A desk draws two to four cards; a phone draws the panel of figures, the total leading. |
| SD2 | The total's note says where the statement stands: "Vence em {date}" while it can be paid, "Paga" once paid, "Fecha em {date}" while open. |
| SD3 | "Em aberto" is the unpaid amount. Its note is the institution's minimum payment when known, else "Nada a pagar" at zero, else the due date. An overdue statement's figure says since when and takes the danger tone. |
| SD4 | "O banco informa" is the institution's total. Its note is "Confere com o total" when the difference is zero, else "Diferença de {amount}" in the warning tone. |
| SD5 | The arithmetic is a receipt under a disclosure "Como o total foi calculado", open on a desk and closed on a phone: "Saldo da fatura anterior", "Compras e encargos", "Estornos e créditos", "Pagamentos", then "Total da fatura" under a rule. Each amount carries its sign ("+", "−") in one end-aligned column; a term at zero is left out (CA2), the purchases and the total never. |
| SD6 | A statement line carries the payee and the counter accounts of its transaction (`payee_id`, `counter_account_ids` of `StatementPosting`). On a phone a line reads as a transaction of `/transactions`: the mark of its category, the payee (else the description) as its title, under it the category, the installment and the role of a credit or a payment, the amount at the end. Every row keeps the column of the line's menu, so amounts and the day's net end on one line. |

## Cross-cutting questions

- R5: New keys for the figure labels and notes, the receipt's terms and the disclosure, in pt-BR and en.
- R6: Dates through `formatDate`; amounts through `useMoneyFormat()`.
- C2, C4: Every amount of a statement is in the card's currency; privacy mode masks them.
- T1: The statement's own dates; no clock.
- S1: `GET /statements/{id}` adds two fields to `StatementPosting`; no operation is added (`TestToolExposure` passes).
- R1 to R4, C1, C3, T2, B1 to B3, D1 to D5: Does not apply.
- S2: Phone route `/cards/$accountId/statements/$statementId` (ADR 027 S3) and the desk.
- S3: Does not apply: the reader can do on the screen what the reader could.
- S4, X1, X2: Does not apply.
