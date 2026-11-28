package toolapi

import (
	"context"
	"slices"

	"github.com/google/uuid"

	"github.com/andrelopes-code/equori/internal/ingestion/app"
	"github.com/andrelopes-code/equori/internal/ingestion/domain"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

type manageImportsAction string

func (manageImportsAction) Values() []string {
	return []string{
		"sync",
		"map_account",
		"resolve_record",
		"reopen_record",
		"undo_decision",
		"rename_connection",
		"delete_connection",
		"delete_integration",
	}
}

type resolution string

func (resolution) Values() []string {
	return []string{app.ActionMatch, app.ActionCreate, app.ActionDiscard}
}

type manageImportsIn struct {
	Action            manageImportsAction `json:"action"                       jsonschema:"operation to propose"`
	ConnectionID      string              `json:"connection_id,omitzero"       jsonschema:"connection, from get_imports"`
	ExternalAccountID string              `json:"external_account_id,omitzero" jsonschema:"for map_account: bank account of the connection, from get_imports"`
	AccountID         string              `json:"account_id,omitzero"          jsonschema:"for map_account: ledger account receiving its lines; absent with ignore"`
	Ignore            bool                `json:"ignore,omitzero"              jsonschema:"for map_account: stop importing it"`
	SyncFrom          tool.Date           `json:"sync_from,omitzero"           jsonschema:"for map_account: first date imported"`
	RecordID          string              `json:"record_id,omitzero"           jsonschema:"for resolve_record, reopen_record and undo_decision: record from get_imports"`
	Resolution        resolution          `json:"resolution,omitzero"          jsonschema:"for resolve_record: match links it to transaction_id, create records a new transaction, discard drops it"`
	TransactionID     string              `json:"transaction_id,omitzero"      jsonschema:"for resolve_record with match: transaction from search_transactions"`
	Name              string              `json:"name,omitzero"                jsonschema:"for rename_connection: new name"`
	IntegrationID     string              `json:"integration_id,omitzero"      jsonschema:"for delete_integration: integration from get_imports"`
}

type manageImportsOut struct {
	ConnectionID      string      `json:"connection_id,omitzero"`
	State             string      `json:"state,omitzero"`
	Batches           []batchView `json:"batches,omitzero"`
	ExternalAccountID string      `json:"external_account_id,omitzero"`
	AccountName       string      `json:"account_name,omitzero"`
	RecordID          string      `json:"record_id,omitzero"`
	TransactionID     string      `json:"transaction_id,omitzero"`
	Deleted           bool        `json:"deleted,omitzero"`
}

// resolvedState is the state a resolution leaves the record in.
var resolvedState = map[resolution]domain.RecordState{
	app.ActionMatch:   domain.StateMatched,
	app.ActionCreate:  domain.StateCreated,
	app.ActionDiscard: domain.StateDiscarded,
}

// importsAction holds the parsed identifiers of a manage_imports call.
type importsAction struct {
	connection, external, account, record, transaction, integration uuid.UUID
}

func parseImportsAction(in manageImportsIn) (importsAction, error) {
	fields := importFields(in)
	name := string(in.Action)

	var err error
	switch in.Action {
	case "sync", "delete_connection":
		err = required(name, fields, "connection_id")
	case "rename_connection":
		err = required(name, fields, "connection_id", "name")
	case "map_account":
		// account_id, ignore and sync_from combine as domain.Mapping.Validate checks.
		err = required(name, slices.DeleteFunc(slices.Clone(fields), func(f field) bool {
			return f.name == "account_id" || f.name == "ignore" || f.name == "sync_from"
		}), "connection_id", "external_account_id")
	case "resolve_record":
		if in.Resolution == app.ActionMatch {
			err = required(name+" with match", fields, "record_id", "resolution", "transaction_id")
		} else {
			err = required(name+" with "+string(in.Resolution), fields, "record_id", "resolution")
		}
	case "reopen_record", "undo_decision":
		err = required(name, fields, "record_id")
	case "delete_integration":
		err = required(name, fields, "integration_id")
	}

	if err != nil {
		return importsAction{}, err
	}

	var a importsAction
	for _, id := range []struct {
		s, field string
		into     *uuid.UUID
	}{
		{in.ConnectionID, "connection_id", &a.connection}, {in.ExternalAccountID, "external_account_id", &a.external},
		{in.AccountID, "account_id", &a.account}, {in.RecordID, "record_id", &a.record},
		{in.TransactionID, "transaction_id", &a.transaction}, {in.IntegrationID, "integration_id", &a.integration},
	} {
		if *id.into, err = optionalID(id.s, id.field); err != nil {
			return importsAction{}, err
		}
	}

	return a, nil
}

func importFields(in manageImportsIn) []field {
	return []field{
		{
			"connection_id",
			in.ConnectionID != "",
		},
		{"external_account_id", in.ExternalAccountID != ""},
		{
			"account_id",
			in.AccountID != "",
		},
		{"ignore", in.Ignore},
		{"sync_from", !in.SyncFrom.IsZero()},
		{
			"record_id",
			in.RecordID != "",
		},
		{"resolution", in.Resolution != ""},
		{"transaction_id", in.TransactionID != ""},
		{"name", in.Name != ""},
		{"integration_id", in.IntegrationID != ""},
	}
}

func (a importsAction) mapping(in manageImportsIn) domain.Mapping {
	m := domain.Mapping{Ignored: in.Ignore}
	if a.account != uuid.Nil {
		m.AccountID = &a.account
	}

	if !in.SyncFrom.IsZero() {
		m.SyncFrom = &in.SyncFrom.Time
	}

	return m
}

func manageImports(svc *app.Service, names AccountNames) tool.Tool {
	return tool.NewWrite(tool.Spec{
		Name: "manage_imports",
		Description: "Proposes an action on imports and bank connections: sync a connection now, map a bank account of a connection " +
			"to a ledger account or ignore it, resolve a record that needs review, reopen a discarded record, undo a sync's decision on a record, rename or delete a connection, or delete an integration without connections. " +
			"Use it when the user asks to sync, map, review or remove a bank link. " +
			"Do not use it to add credentials or a new connection: the user does that on screen, and get_help explains it. " +
			"The user confirms first.",
		Effect: tool.Destructive,
	}, func(ctx context.Context, booksID int64, in manageImportsIn) (tool.Preview, error) {
		return previewImportsAction(ctx, svc, names, booksID, in)
	}, func(ctx context.Context, booksID int64, in manageImportsIn) (manageImportsOut, error) {
		return applyImportsAction(ctx, svc, names, booksID, in)
	})
}

func applyImportsAction(
	ctx context.Context,
	svc *app.Service,
	names AccountNames,
	booksID int64,
	in manageImportsIn,
) (manageImportsOut, error) {
	a, err := parseImportsAction(in)
	if err != nil {
		return manageImportsOut{}, err
	}

	switch in.Action {
	case "sync":
		return applySync(ctx, svc, names, booksID, a)
	case "map_account":
		return applyMapAccount(ctx, svc, names, booksID, a, in)
	case "resolve_record":
		return applyResolve(ctx, svc, booksID, a, in)
	case "reopen_record":
		rec, _, err := svc.Reopen(ctx, booksID, a.record)
		if err != nil {
			return manageImportsOut{}, err
		}

		return manageImportsOut{RecordID: rec.ID.String(), State: string(rec.State)}, nil
	case "undo_decision":
		rec, _, err := svc.UndoDecision(ctx, booksID, a.record)
		if err != nil {
			return manageImportsOut{}, err
		}

		out := manageImportsOut{RecordID: rec.ID.String(), State: string(rec.State)}
		if rec.TransactionID != uuid.Nil {
			out.TransactionID = rec.TransactionID.String()
		}

		return out, nil
	case "rename_connection":
		_, err := svc.RenameConnection(ctx, booksID, a.connection, in.Name)
		return manageImportsOut{ConnectionID: in.ConnectionID}, err
	case "delete_connection":
		return manageImportsOut{Deleted: true}, svc.DeleteConnection(ctx, booksID, a.connection)
	}

	return manageImportsOut{Deleted: true}, svc.DeleteIntegration(ctx, booksID, a.integration)
}

func applySync(
	ctx context.Context,
	svc *app.Service,
	names AccountNames,
	booksID int64,
	a importsAction,
) (manageImportsOut, error) {
	c, batches, err := svc.SyncConnection(ctx, booksID, a.connection)
	if err != nil {
		return manageImportsOut{}, err
	}

	named, err := names(ctx, booksID)
	if err != nil {
		return manageImportsOut{}, err
	}

	out := manageImportsOut{
		ConnectionID: c.ID.String(),
		State:        string(c.State),
		Batches:      []batchView{},
	}
	for _, b := range batches {
		out.Batches = append(out.Batches, toBatchView(b, named))
	}

	return out, nil
}

func applyMapAccount(
	ctx context.Context,
	svc *app.Service,
	names AccountNames,
	booksID int64,
	a importsAction,
	in manageImportsIn,
) (manageImportsOut, error) {
	ext, err := svc.MapAccount(ctx, booksID, a.connection, a.external, a.mapping(in))
	if err != nil {
		return manageImportsOut{}, err
	}

	out := manageImportsOut{ExternalAccountID: ext.ID.String(), State: string(ext.State())}
	if ext.AccountID != nil {
		named, err := names(ctx, booksID)
		if err != nil {
			return manageImportsOut{}, err
		}

		out.AccountName = named[*ext.AccountID]
	}

	return out, nil
}

// applyResolve settles the record with one transaction; the tool takes no transaction_ids, since
// the catalog sits at its size ceiling (A273).
func applyResolve(
	ctx context.Context,
	svc *app.Service,
	booksID int64,
	a importsAction,
	in manageImportsIn,
) (manageImportsOut, error) {
	rec, _, err := svc.Resolve(ctx, booksID, a.record, string(in.Resolution), a.transaction, nil)
	if err != nil {
		return manageImportsOut{}, err
	}

	out := manageImportsOut{RecordID: rec.ID.String(), State: string(rec.State)}
	if rec.TransactionID != uuid.Nil {
		out.TransactionID = rec.TransactionID.String()
	}

	return out, nil
}
