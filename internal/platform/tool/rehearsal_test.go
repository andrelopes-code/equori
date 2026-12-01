package tool

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"testing"
)

// ADR 041: the preview runs the call of the rehearsed tool and returns its refusal; the
// rehearsal of an accepted call leaves the preview as it was and the real handler unrun.
func TestRegistryPreviewRehearses(t *testing.T) {
	t.Parallel()

	calls, rehearsals := 0, 0
	build := func(refuse bool) Tool {
		return NewWrite(Spec{Name: "rename", Description: "Rename an account.", Effect: Write},
			func(_ context.Context, _ int64, in renameIn) (Preview, error) {
				return Preview{Action: "rename", Target: "Account Checking"}, nil
			},
			func(_ context.Context, _ int64, in renameIn) (echoOut, error) {
				if !refuse {
					calls++
				}

				if in.Name == "taken" {
					return echoOut{}, &Error{Code: "name_taken", Detail: "the name exists"}
				}

				return echoOut{Text: in.Name}, nil
			})
	}
	rehearse := func(_ context.Context, fn func(Tool) error) error {
		rehearsals++
		return fn(build(true))
	}

	r, err := NewRegistry(
		slog.New(slog.NewTextHandler(&strings.Builder{}, nil)),
		Group{Tools: []Tool{Rehearsed(build(false), rehearse)}},
	)
	if err != nil {
		t.Fatal(err)
	}

	_, res, err := r.Preview(userCtx(t), "rename", json.RawMessage(`{"name":"taken"}`))
	if err != nil {
		t.Fatal(err)
	}

	assertError(t, res, "name_taken", "")

	p, res, err := r.Preview(userCtx(t), "rename", json.RawMessage(`{"name":"Main"}`))
	if err != nil || res.IsError || p.Action != "rename" {
		t.Fatalf("preview = %+v, res = %s, err = %v", p, res.Content, err)
	}

	if rehearsals != 2 || calls != 0 {
		t.Errorf("rehearsals = %d, calls = %d", rehearsals, calls)
	}
}

func TestRegistryPreviewRehearsalFailure(t *testing.T) {
	t.Parallel()

	failed := errors.New("database down")
	tl := NewWrite(Spec{Name: "rename", Description: "Rename an account.", Effect: Write},
		func(context.Context, int64, renameIn) (Preview, error) { return Preview{}, nil },
		func(context.Context, int64, renameIn) (echoOut, error) { return echoOut{}, nil })
	logs := &strings.Builder{}

	r, err := NewRegistry(
		slog.New(slog.NewTextHandler(logs, nil)),
		Group{Tools: []Tool{Rehearsed(tl, func(context.Context, func(Tool) error) error {
			return failed
		})}},
	)
	if err != nil {
		t.Fatal(err)
	}

	_, res, err := r.Preview(userCtx(t), "rename", json.RawMessage(`{"name":"x"}`))
	if err != nil {
		t.Fatal(err)
	}

	assertError(t, res, "internal_error", "")

	if !strings.Contains(logs.String(), "database down") {
		t.Errorf("log = %s", logs)
	}
}
