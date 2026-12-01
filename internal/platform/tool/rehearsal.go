package tool

import "context"

// Rehearsal runs fn on the tool built over a copy of a module's data that is rolled back after
// fn returns (ADR 041). It returns the error of fn, or the error of the copy itself.
type Rehearsal func(ctx context.Context, fn func(Tool) error) error

// Rehearsed returns t with a preview that also runs the call on the tool rehearse builds, so the
// confirmation refuses nothing the preview accepted. A tool whose call writes outside the data
// rehearse rolls back is not rehearsed.
func Rehearsed(t Tool, rehearse Rehearsal) Tool {
	t.rehearse = rehearse

	return t
}
