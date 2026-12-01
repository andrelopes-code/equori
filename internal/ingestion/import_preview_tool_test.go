package ingestion_test

import (
	"encoding/json"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/platform/auth"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

// ADR 041 R3: the import writes to the ledger, so it is not rehearsed; its preview reads the file
// as the import does and meets its refusals: a csv file without a profile, and a category.
func TestImportStatementFilePreviewMeetsTheCall(t *testing.T) {
	t.Parallel()
	h := apitest.New(t)
	checking := h.Account("Itaú checking", "asset", "checking", nil)
	food := h.Account("Food", "expense", "", nil)
	file := attachToConversation(
		t,
		h,
		"itau.csv",
		[]byte("Data;Valor;Histórico\n03/10/2026;-12,50;Padaria\n"),
	)

	for _, account := range []string{checking, food} {
		args := map[string]any{"file_id": file, "account_id": account}

		b, err := json.Marshal(args)
		if err != nil {
			t.Fatal(err)
		}

		_, got, err := h.App.Tools.Preview(
			h.WithIdentity("owner@example.com", auth.RoleOwner),
			"import_statement_file",
			b,
		)
		if err != nil {
			t.Fatal(err)
		}

		call := h.Tool("import_statement_file", args)

		var want, have tool.Error
		if !call.IsError || json.Unmarshal(call.Content, &want) != nil {
			t.Fatalf("call = %s", call.Content)
		}

		if !got.IsError || json.Unmarshal(got.Content, &have) != nil || have.Code != want.Code {
			t.Errorf("preview = %s, call = %s", got.Content, call.Content)
		}
	}
}
