package app

import (
	"context"
	"fmt"
	"slices"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/classification/domain"
	"github.com/andrelopes-code/equori/internal/platform/page"
)

type Service struct {
	repo   Repository
	ledger Ledger
}

func NewService(repo Repository, ledger Ledger) *Service {
	return &Service{repo: repo, ledger: ledger}
}

// DryRun runs fn on the service over a repository whose writes are rolled back, so a preview
// meets every refusal of the call it shows (ADR 041). The writes to the ledger are skipped: they
// leave the rolled-back transaction (ADR 041 R3).
func (s *Service) DryRun(ctx context.Context, fn func(*Service) error) error {
	return s.repo.DryRun(ctx, func(r Repository) error {
		return fn(&Service{repo: r, ledger: dryLedger{s.ledger}})
	})
}

// dryLedger reads the ledger and applies no categorization or transfer.
type dryLedger struct{ Ledger }

func (dryLedger) Categorize(_ context.Context, _ int64, cs []Categorization) ([]error, error) {
	return make([]error, len(cs)), nil
}

func (dryLedger) Transfer(context.Context, int64, TransferRequest) (bool, error) {
	return true, nil
}

func (s *Service) ListRules(
	ctx context.Context,
	booksID int64,
	p page.Request[RuleKey],
) ([]domain.Rule, *RuleKey, error) {
	return s.repo.ListRules(ctx, booksID, p)
}

func (s *Service) Rule(ctx context.Context, booksID int64, id uuid.UUID) (domain.Rule, error) {
	return s.repo.Rule(ctx, booksID, id)
}

func (s *Service) CreateRule(
	ctx context.Context,
	booksID int64,
	r domain.Rule,
) (domain.Rule, error) {
	r, err := s.checkRule(ctx, booksID, r)
	if err != nil {
		return domain.Rule{}, err
	}

	return s.repo.InsertRule(ctx, booksID, r)
}

// ChangeRule replaces everything but the priority.
func (s *Service) ChangeRule(
	ctx context.Context,
	booksID int64,
	r domain.Rule,
) (domain.Rule, error) {
	r, err := s.checkRule(ctx, booksID, r)
	if err != nil {
		return domain.Rule{}, err
	}

	return s.repo.UpdateRule(ctx, booksID, r)
}

func (s *Service) DeleteRule(ctx context.Context, booksID int64, id uuid.UUID) error {
	return s.repo.DeleteRule(ctx, booksID, id)
}

// ReorderRules gives the rules of ids the priorities 1..n; ids is every rule exactly once.
func (s *Service) ReorderRules(
	ctx context.Context,
	booksID int64,
	ids []uuid.UUID,
) ([]domain.Rule, error) {
	err := s.repo.InTx(ctx, func(r Repository) error {
		current, err := r.LockRuleIDs(ctx, booksID)
		if err != nil {
			return err
		}

		sorted := slices.Clone(ids)
		slices.SortFunc(sorted, compareIDs)
		slices.SortFunc(current, compareIDs)

		if !slices.Equal(sorted, current) {
			return &domain.FieldError{
				Field:   "rule_ids",
				Message: "must list every rule exactly once",
				Err:     domain.ErrValidation,
			}
		}

		return r.SetPriorities(ctx, booksID, ids)
	})
	if err != nil {
		return nil, err
	}

	rules, _, err := s.repo.ListRules(ctx, booksID, page.Request[RuleKey]{Limit: len(ids)})

	return rules, err
}

func compareIDs(a, b uuid.UUID) int { return slices.Compare(a[:], b[:]) }

// checkRule validates r and its references to the book's categories, payees and accounts.
func (s *Service) checkRule(
	ctx context.Context,
	booksID int64,
	r domain.Rule,
) (domain.Rule, error) {
	r, err := domain.NewRule(r)
	if err != nil {
		return domain.Rule{}, err
	}

	accounts, err := s.accounts(ctx, booksID)
	if err != nil {
		return domain.Rule{}, err
	}

	payeeFields := map[uuid.UUID]string{}

	payees, err := checkConditionRefs(r, accounts, payeeFields)
	if err != nil {
		return domain.Rule{}, err
	}

	payees, err = checkActionRefs(r, accounts, payees, payeeFields)
	if err != nil {
		return domain.Rule{}, err
	}

	if err := s.checkPayees(ctx, booksID, payees, payeeFields); err != nil {
		return domain.Rule{}, err
	}

	return r, nil
}

// checkConditionRefs validates the account references of the conditions and returns the payee
// references, recording the field of each in payeeFields.
func checkConditionRefs(
	r domain.Rule,
	accounts map[uuid.UUID]Account,
	payeeFields map[uuid.UUID]string,
) ([]uuid.UUID, error) {
	var payees []uuid.UUID

	for i, c := range r.Conditions {
		field := fmt.Sprintf("conditions[%d].value", i)
		for _, id := range c.IDs {
			switch c.Field {
			case domain.FieldAccount:
				if a, ok := accounts[id]; !ok || !a.isBalance() {
					return nil, invalidRef(field, "must be asset or liability accounts")
				}
			case domain.FieldPayee:
				payees = append(payees, id)
				payeeFields[id] = field
			}
		}
	}

	return payees, nil
}

// checkActionRefs validates the references of the actions and returns payees extended with the
// payee references of the actions, recording the field of each in payeeFields.
func checkActionRefs(
	r domain.Rule,
	accounts map[uuid.UUID]Account,
	payees []uuid.UUID,
	payeeFields map[uuid.UUID]string,
) ([]uuid.UUID, error) {
	for i, a := range r.Actions {
		field := fmt.Sprintf("actions[%d]", i)
		if a.Type == domain.ActionSetCategory {
			if c, ok := accounts[a.CategoryID]; !ok || !c.isCategory() || c.isUncategorized() {
				return nil, invalidRef(
					field+".category_id",
					"must be an income or expense category",
				)
			}
		}

		for j, p := range a.Parts {
			if c, ok := accounts[p.CategoryID]; !ok || !c.isCategory() || c.isUncategorized() {
				return nil, invalidRef(
					fmt.Sprintf("%s.parts[%d].category_id", field, j),
					"must be an income or expense category",
				)
			}
		}

		if a.Type == domain.ActionTransfer || a.Type == domain.ActionMarkReimbursable {
			t, ok := accounts[a.AccountID]
			switch {
			case !ok || !t.isBalance():
				return nil, invalidRef(field+".account_id", "must be an asset or liability account")
			case a.Type == domain.ActionMarkReimbursable && t.Kind != "receivable":
				return nil, invalidRef(field+".account_id", "must be a receivable account")
			}
		}

		if a.Type == domain.ActionSetPayee {
			payees = append(payees, a.PayeeID)
			payeeFields[a.PayeeID] = field + ".payee_id"
		}
	}

	return payees, nil
}

// checkPayees rejects the first payee reference that the ledger does not know.
func (s *Service) checkPayees(
	ctx context.Context,
	booksID int64,
	payees []uuid.UUID,
	payeeFields map[uuid.UUID]string,
) error {
	if len(payees) > 0 {
		missing, err := s.ledger.MissingPayees(ctx, booksID, payees)
		if err != nil {
			return err
		}

		if len(missing) > 0 {
			return invalidRef(payeeFields[missing[0]], "unknown payee")
		}
	}

	return nil
}

func (s *Service) accounts(ctx context.Context, booksID int64) (map[uuid.UUID]Account, error) {
	as, err := s.ledger.AccountFacts(ctx, booksID)
	if err != nil {
		return nil, err
	}

	out := make(map[uuid.UUID]Account, len(as))
	for _, a := range as {
		out[a.ID] = a
	}

	return out, nil
}

func invalidRef(field, message string) error {
	return &domain.FieldError{Field: field, Message: message, Err: domain.ErrValidation}
}
