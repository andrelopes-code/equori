package ingestion_test

import (
	"encoding/json"
	"testing"

	pluggy "github.com/andrelopes-code/equori/internal/ingestion/aggregator/pluggy/client"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// ADR 041 R3: the preview of manage_imports map_account meets the refusals of the mapping: an
// account in another currency, and a card for a checking account.
func TestMapAccountPreviewMeetsTheCall(t *testing.T) {
	t.Parallel()
	a := newAggregator(t)
	a.serveItem(pluggyClient, nubankItem, "Nubank")
	in := a.integrate(a.h.Client, "Meu Pluggy", pluggyClient, pluggySecret)
	conn := a.mustConnect(a.h.Client, in.ID, nubankItem)
	usd := a.h.Account("Wise", "asset", "checking", map[string]any{"currency": "USD"})
	visa := a.h.Card("Itaú Visa", 3, 10, "next")
	ext := externalAccount(conn, pluggy.SubtypeChecking).ID

	for _, account := range []string{usd, visa} {
		args := map[string]any{
			"action":              "map_account",
			"connection_id":       conn.ID,
			"external_account_id": ext,
			"account_id":          account,
			"sync_from":           "2026-10-01",
		}

		_, got := preview(t, a.h, "manage_imports", args)
		call := a.h.Tool("manage_imports", args)

		var want, have tool.Error
		if !call.IsError || json.Unmarshal(call.Content, &want) != nil {
			t.Fatalf("call = %s", call.Content)
		}

		if !got.IsError || json.Unmarshal(got.Content, &have) != nil || have.Code != want.Code {
			t.Errorf("preview = %s, call = %s", got.Content, call.Content)
		}
	}
}
