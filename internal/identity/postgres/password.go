package postgres

import (
	"context"

	"github.com/andrelopes-code/equori/internal/identity/app"
)

func (r *Repository) ReplacePassword(ctx context.Context, c app.PasswordChange) error {
	return r.withMemberLock(ctx, c.MemberID, func(q *Queries) error {
		params := UpdatePasswordParams{PasswordHash: c.Hash, ID: c.MemberID}
		if c.Replaces != "" {
			params.Replaces = &c.Replaces
		}

		n, err := q.UpdatePassword(ctx, params)
		if err != nil {
			return err
		}

		if n == 0 {
			return app.ErrPasswordInvalid
		}

		if err := q.DeleteMemberLoginChallenges(ctx, c.MemberID); err != nil {
			return err
		}

		return endSessions(ctx, q, c.MemberID, c.KeepSession)
	})
}

// endSessions deletes the member's sessions except keep; nil keep deletes every one.
func endSessions(ctx context.Context, q *Queries, memberID int64, keep []byte) error {
	if keep == nil {
		return q.DeleteMemberSessions(ctx, memberID)
	}

	return q.DeleteOtherSessions(
		ctx,
		DeleteOtherSessionsParams{MemberID: memberID, TokenHash: keep},
	)
}
