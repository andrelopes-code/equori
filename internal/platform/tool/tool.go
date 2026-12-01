// Package tool defines the operations language models call, and their registry (ADR 012).
package tool

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"regexp"

	"github.com/andrelopes-code/equori/internal/platform/auth"

	"github.com/google/jsonschema-go/jsonschema"
)

type Effect int

const (
	ReadOnly Effect = iota + 1
	Write
	Destructive
)

func (e Effect) String() string {
	switch e {
	case ReadOnly:
		return "read_only"
	case Write:
		return "write"
	case Destructive:
		return "destructive"
	}

	return fmt.Sprintf("Effect(%d)", int(e))
}

type Spec struct {
	Name        string
	Description string
	Effect      Effect
	// Idempotent reports that repeating a call with the same arguments changes nothing more.
	Idempotent bool
	// Role is the lowest book role that may call the tool; empty asks for no role beyond the one
	// that the effect needs. A call from a lower role, or from a context without a role, is refused
	// with book_role_required, as the HTTP operation with the same x-book-role is (ADR 029).
	Role auth.BookRole
	// Internal marks a write that only runs as the inverse of another call: it is declared to no
	// model and to no MCP client, so it adds nothing to the catalog a model reads.
	Internal bool
}

// Tool is a Spec with its schemas and its handler, with the argument and result types erased.
type Tool struct {
	spec          Spec
	input, output inferred
	call          func(ctx context.Context, booksID int64, args []byte) (any, error)
	preview       func(ctx context.Context, booksID int64, args []byte) (Preview, error)
	undo          func(args, result []byte, reason string) (Undo, bool)
	rehearse      Rehearsal
}

var namePattern = regexp.MustCompile(`^[a-z][a-z0-9_]{0,63}$`)

// New builds a tool from a typed handler. It panics on a definition ADR 012 rejects, so a
// broken tool stops startup.
func New[In, Out any](s Spec, h func(ctx context.Context, booksID int64, in In) (Out, error)) Tool {
	switch {
	case !namePattern.MatchString(s.Name):
		panic(fmt.Sprintf("tool %q: name must match %s", s.Name, namePattern))
	case s.Description == "":
		panic(fmt.Sprintf("tool %s: empty description", s.Name))
	case s.Effect < ReadOnly || s.Effect > Destructive:
		panic(fmt.Sprintf("tool %s: invalid effect %d", s.Name, s.Effect))
	}

	input := schemaFor[In]()
	if input.err != nil {
		panic(fmt.Sprintf("tool %s: input: %v", s.Name, input.err))
	}

	output := schemaFor[Out]()
	if output.err != nil {
		panic(fmt.Sprintf("tool %s: output: %v", s.Name, output.err))
	}

	return Tool{
		spec: s, input: input, output: output,
		call: func(ctx context.Context, booksID int64, args []byte) (any, error) {
			var v In
			// The schema has accepted args; what fails here is a value, such as a malformed date.
			if err := json.Unmarshal(args, &v); err != nil {
				return nil, invalidArguments(err.Error())
			}

			return h(ctx, booksID, v)
		},
	}
}

// validate normalizes empty arguments to {} and checks them against the input schema.
func (t Tool) validate(args json.RawMessage) (json.RawMessage, *Error) {
	if trimmed := bytes.TrimSpace(args); len(trimmed) == 0 || string(trimmed) == "null" {
		args = json.RawMessage(`{}`)
	}

	var v any
	if err := json.Unmarshal(args, &v); err != nil {
		return nil, invalidArguments("arguments are not valid JSON: " + err.Error())
	}

	if _, ok := v.(map[string]any); !ok {
		return nil, invalidArguments("arguments must be a JSON object")
	}

	if err := t.input.resolved.Validate(v); err != nil {
		return nil, invalidArguments(err.Error())
	}

	return args, nil
}

func (t Tool) Spec() Spec                       { return t.spec }
func (t Tool) InputSchema() *jsonschema.Schema  { return t.input.schema }
func (t Tool) OutputSchema() *jsonschema.Schema { return t.output.schema }
func (t Tool) InputJSON() json.RawMessage       { return t.input.json }
func (t Tool) OutputJSON() json.RawMessage      { return t.output.json }

// ValidateOutput checks a result against the output schema; tests run it on every result.
func (t Tool) ValidateOutput(content json.RawMessage) error {
	var v any
	if err := json.Unmarshal(content, &v); err != nil {
		return err
	}

	return t.output.resolved.Validate(v)
}
