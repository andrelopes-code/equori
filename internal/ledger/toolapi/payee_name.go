package toolapi

import (
	"context"
	"strings"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ledger/app"
	"github.com/andrelopes-code/equori/internal/platform/page"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// planPayee resolves payee_id or payee_name. A name that no payee of the book carries is
// returned as create: the confirmation creates it, the preview does not.
func planPayee(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	payeeID, payeeName string,
) (id uuid.UUID, create string, err error) {
	if payeeName == "" {
		id, err = optionalID(payeeID, "payee_id")

		return id, "", err
	}

	if payeeID != "" {
		return uuid.Nil, "", tool.InvalidArgument("payee_name", "cannot be combined with payee_id")
	}

	name := strings.TrimSpace(payeeName)
	if name == "" {
		return uuid.Nil, "", tool.InvalidArgument("payee_name", "must not be blank")
	}

	all, err := allPages(func(p page.Request[app.PayeeKey]) ([]app.Payee, *app.PayeeKey, error) {
		return svc.ListPayees(ctx, booksID, p)
	})
	if err != nil {
		return uuid.Nil, "", err
	}

	for _, py := range all {
		if strings.EqualFold(strings.TrimSpace(py.Name), name) {
			return py.ID, "", nil
		}
	}

	return uuid.Nil, name, nil
}

// createdPayee returns the ID of the payee that create names, or id when create is empty.
func createdPayee(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	id uuid.UUID,
	create string,
) (uuid.UUID, error) {
	if create == "" {
		return id, nil
	}

	py, err := svc.CreatePayee(ctx, booksID, create)

	return py.ID, err
}
