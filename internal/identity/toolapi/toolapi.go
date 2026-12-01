// Package toolapi declares the identity module's tools for language models (ADR 012).
package toolapi

import (
	"context"

	"github.com/andrelopes-code/equori/internal/identity/app"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

func Tools(svc *app.Service) []tool.Tool {
	return []tool.Tool{
		rehearsed(svc, updateProfile),
		getBookAccess(svc),
		rehearsed(svc, manageBook),
		rehearsed(svc, setAppearance),
		getAppearance(svc),
	}
}

// rehearsed builds a write tool whose preview runs its call on a copy of the identity data that
// is rolled back (ADR 041).
func rehearsed(svc *app.Service, build func(*app.Service) tool.Tool) tool.Tool {
	return tool.Rehearsed(build(svc), func(ctx context.Context, fn func(tool.Tool) error) error {
		return svc.DryRun(ctx, func(dry *app.Service) error { return fn(build(dry)) })
	})
}
