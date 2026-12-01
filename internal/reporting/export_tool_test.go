package reporting_test

import (
	"encoding/json"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/platform/auth"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

type toolExport struct {
	Status       string `json:"status"`
	Size         int64  `json:"size"`
	DownloadPath string `json:"download_path"`
}

func exportTool(t *testing.T, h *apitest.Harness, name string) toolExport {
	t.Helper()

	r := h.Tool(name, map[string]any{})
	if r.IsError {
		t.Fatalf("%s = %s", name, r.Content)
	}

	var out toolExport
	if err := json.Unmarshal(r.Content, &out); err != nil {
		t.Fatal(err)
	}

	return out
}

// TestExportTools requests an export through the tool, refuses a second one while the
// first is pending and reads the download path once the archive is ready.
func TestExportTools(t *testing.T) {
	t.Parallel()
	h := apitest.New(t, apitest.Today("2026-10-26"))

	h.ExpectToolError(h.Tool("get_export", map[string]any{}), "not_found", "")

	if _, r := previewExport(t, h); r.IsError {
		t.Fatalf("preview without an export = %s", r.Content)
	}

	if got := exportTool(
		t,
		h,
		"request_export",
	); got.Status != "pending" ||
		got.DownloadPath != "" {
		t.Fatalf("requested = %+v", got)
	}

	h.ExpectToolError(h.Tool("request_export", map[string]any{}), "export_pending", "")

	// ADR 041 R3: the preview meets the refusal of the call.
	_, r := previewExport(t, h)
	h.ExpectToolError(r, "export_pending", "")
	h.Dispatch()

	got := exportTool(t, h, "get_export")
	if got.Status != "ready" || got.Size == 0 ||
		got.DownloadPath != "/api/v1/exports/current/content" {
		t.Fatalf("ready = %+v", got)
	}
}

func previewExport(t *testing.T, h *apitest.Harness) (tool.Preview, tool.Result) {
	t.Helper()

	p, r, err := h.App.Tools.Preview(
		h.WithIdentity("owner@example.com", auth.RoleOwner),
		"request_export",
		[]byte(`{}`),
	)
	if err != nil {
		t.Fatal(err)
	}

	return p, r
}
