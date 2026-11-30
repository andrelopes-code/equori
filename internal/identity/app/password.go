package app

import (
	"context"
	"fmt"

	"github.com/andrelopes-code/equori/internal/identity/domain"
	"github.com/andrelopes-code/equori/internal/identity/password"
)

// PasswordChange is the write of a new password hash (HA59, HA61).
type PasswordChange struct {
	MemberID int64
	Hash     string
	// Replaces is the hash the caller verified; empty sets the password unconditionally.
	Replaces string
	// KeepSession is the token hash of the session that stays; nil ends every session.
	KeepSession []byte
}

// ChangePassword checks current, stores the hash of next and ends the member's other sessions and
// pending logins (HA56 to HA59). A rejected next costs no attempt of the login throttle (HA58).
func (s *Service) ChangePassword(
	ctx context.Context,
	memberID int64,
	sessionToken, current, next string,
) error {
	if err := validateNewPassword(current, next); err != nil {
		return err
	}

	member, err := s.repo.MemberByID(ctx, memberID)
	if err != nil {
		return fmt.Errorf("load member %d: %w", memberID, err)
	}

	if err := s.checkPassword(ctx, member, current); err != nil {
		return err
	}

	hash, err := s.hashPassword(ctx, next)
	if err != nil {
		return err
	}

	return s.repo.ReplacePassword(ctx, PasswordChange{
		MemberID:    memberID,
		Hash:        hash,
		Replaces:    member.PasswordHash,
		KeepSession: domain.HashToken(sessionToken),
	})
}

// SetPassword stores the hash of plain for the member with email and ends every session and
// pending login of the member (HA61); ErrNotFound for an unknown email.
func (s *Service) SetPassword(ctx context.Context, email, plain string) (int64, error) {
	if err := domain.ValidatePassword(plain); err != nil {
		return 0, err
	}

	email, err := domain.NormalizeEmail(email)
	if err != nil {
		return 0, ErrNotFound
	}

	m, err := s.repo.MemberByEmail(ctx, email)
	if err != nil {
		return 0, err
	}

	hash, err := s.hashPassword(ctx, plain)
	if err != nil {
		return 0, err
	}

	if err := s.repo.ReplacePassword(ctx, PasswordChange{MemberID: m.ID, Hash: hash}); err != nil {
		return 0, err
	}

	return m.ID, nil
}

// hashPassword runs argon2id in a hash slot.
func (s *Service) hashPassword(ctx context.Context, plain string) (string, error) {
	release, err := s.acquireHashSlot(ctx)
	if err != nil {
		return "", err
	}
	defer release()

	return password.Hash(plain, s.cost), nil
}

// validateNewPassword applies HA58 to next.
func validateNewPassword(current, next string) error {
	if err := domain.ValidatePassword(next); err != nil {
		return &domain.FieldError{Field: "new_password", Message: err.Error()}
	}

	if next == current {
		return &domain.FieldError{
			Field:   "new_password",
			Message: "must differ from the current password",
		}
	}

	return nil
}
