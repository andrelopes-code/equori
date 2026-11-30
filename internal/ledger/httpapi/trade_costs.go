package httpapi

import (
	"context"
	"net/http"

	"github.com/andrelopes-code/equori/internal/platform/auth"
	"github.com/andrelopes-code/equori/internal/platform/httpserver"
)

func (s *Server) setTradeCosts(
	ctx context.Context,
	r *http.Request,
	in SetTradeCostsJSONRequestBody,
) (BrokerageNote, error) {
	id, err := httpserver.PathUUID(r, "id")
	if err != nil {
		return BrokerageNote{}, err
	}

	fees, err := fromMoneyAPI("fees", in.Fees)
	if err != nil {
		return BrokerageNote{}, err
	}

	taxes, err := optMoneyAPI("taxes", in.Taxes)
	if err != nil {
		return BrokerageNote{}, err
	}

	corrected, err := s.svc.SetTradeCosts(ctx, auth.MustBooksID(ctx), id, fees, taxes)
	if err != nil {
		return BrokerageNote{}, err
	}

	out := BrokerageNote{Transactions: make([]Transaction, len(corrected))}
	for i, t := range corrected {
		out.Transactions[i] = toTransactionAPI(t)
	}

	return out, nil
}
