package httpapi

import (
	"context"
	"net/http"

	"github.com/andrelopes-code/equori/internal/platform/httpserver"
)

// changePassword applies HA56 to HA59 and logs HA62; the session of the request stays.
func (s *Server) changePassword(
	ctx context.Context,
	r *http.Request,
	in ChangePasswordJSONRequestBody,
) (httpserver.None, error) {
	member, err := currentMember(ctx)
	if err != nil {
		return httpserver.None{}, err
	}

	if err := s.svc.ChangePassword(
		ctx,
		member.ID,
		cookieValue(r, CookieName),
		in.CurrentPassword,
		in.NewPassword,
	); err != nil {
		return httpserver.None{}, err
	}

	s.log.InfoContext(
		ctx,
		"password changed",
		"member_id",
		member.ID,
		"via",
		"api",
		"request_id",
		httpserver.RequestID(ctx),
	)

	return httpserver.None{}, nil
}
