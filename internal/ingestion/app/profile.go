package app

import (
	"context"
	"slices"
	"strings"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ingestion/charset"
	"github.com/andrelopes-code/equori/internal/ingestion/domain"
)

func (s *Service) Profile(
	ctx context.Context,
	booksID int64,
	accountID uuid.UUID,
) (domain.Profile, error) {
	return s.repo.Profile(ctx, booksID, accountID)
}

// SaveProfile replaces the account's CSV profile; an account of another book is ErrNotFound.
func (s *Service) SaveProfile(ctx context.Context, p domain.Profile) (domain.Profile, error) {
	p, err := checkedProfile(p)
	if err != nil {
		return domain.Profile{}, err
	}

	return s.repo.SaveProfile(ctx, p)
}

// CheckProfile returns the refusal SaveProfile gives the fields of p; the preview checks the
// account itself (ADR 041 R3).
func (s *Service) CheckProfile(p domain.Profile) error {
	_, err := checkedProfile(p)

	return err
}

func checkedProfile(p domain.Profile) (domain.Profile, error) {
	p, err := domain.NewProfile(p)
	if err != nil {
		return domain.Profile{}, err
	}

	if !slices.Contains(charset.Names(), p.Encoding) {
		return domain.Profile{}, &domain.FieldError{
			Field:   "encoding",
			Message: "must be one of " + strings.Join(charset.Names(), ", "),
		}
	}

	return p, nil
}
