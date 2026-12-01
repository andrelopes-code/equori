package app

import (
	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ingestion/domain"
	"github.com/andrelopes-code/equori/internal/platform/money"
)

func confirmed(m domain.StoredMovement, txID *uuid.UUID) MovementChange {
	return MovementChange{
		ID:            m.ID,
		State:         domain.MovementConfirmed,
		TransactionID: txID,
		ApplicationID: m.ApplicationID,
	}
}

func reopened(m domain.StoredMovement, applicationID uuid.UUID) MovementChange {
	return MovementChange{ID: m.ID, State: domain.MovementPending, ApplicationID: applicationID}
}

// taxChanges moves the tax movements attached to the reviewed sale to state.
func taxChanges(r reviewed, state string) []MovementChange {
	var out []MovementChange

	for i, p := range r.proposals {
		if p.Kind == domain.ProposalTaxOfSale && p.SaleIndex == r.index {
			m := r.inv.Movements[i]
			out = append(
				out,
				MovementChange{ID: m.ID, State: state, ApplicationID: m.ApplicationID},
			)
		}
	}

	return out
}

// otherConfirmed tells whether a movement other than the reviewed one holds a confirmation.
func otherConfirmed(r reviewed) bool {
	for i, m := range r.inv.Movements {
		if i != r.index && m.State == domain.MovementConfirmed &&
			r.proposals[i].Kind != domain.ProposalTaxOfSale {
			return true
		}
	}

	return false
}

func absolute(m money.Money) money.Money {
	if m.IsNegative() {
		return m.Neg()
	}

	return m
}

// confirmable is the refusal of a confirmation that the movement and c give, before any write.
func confirmable(r reviewed, c Confirmation) error {
	kind := r.proposal().Kind
	if kind == domain.ProposalNone || kind == domain.ProposalTaxOfSale {
		return noProposal()
	}

	if r.movement().State != domain.MovementPending {
		return ErrMovementResolved
	}

	if c.Withheld != nil && kind != domain.ProposalIncome {
		return &domain.FieldError{Field: "withheld", Message: "is used by an income only"}
	}

	switch kind {
	case domain.ProposalApplication:
		_, err := newApplication(r, c.BrokerageID, c.CashAccountID)
		return err
	case domain.ProposalContribution, domain.ProposalSale, domain.ProposalIncome:
		if r.inv.Instrument == nil || r.inv.AccountID == nil || r.inv.BrokerageID == nil {
			return ErrInvestmentNotApplied
		}
	default:
		return noProposal()
	}

	if kind == domain.ProposalIncome && c.CategoryID == uuid.Nil {
		return &domain.FieldError{Field: "category_id", Message: "is required to confirm an income"}
	}

	return nil
}

// dismissable is the refusal of dismissing the reviewed movement.
func dismissable(r reviewed) error {
	if r.movement().State != domain.MovementPending {
		return ErrMovementResolved
	}

	if r.proposal().Kind == domain.ProposalTaxOfSale {
		return noProposal()
	}

	return nil
}

// undoable is the refusal of undoing the reviewed movement.
func undoable(r reviewed) error {
	m, p := r.movement(), r.proposal()

	switch {
	case p.Kind == domain.ProposalTaxOfSale:
		return noProposal()
	case m.State == domain.MovementPending:
		return ErrMovementResolved
	case m.State == domain.MovementDismissed:
		return nil
	case p.Kind == domain.ProposalApplication && otherConfirmed(r):
		return ErrLaterMovementConfirmed
	}

	return nil
}
