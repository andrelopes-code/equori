// Package web embeds the built single-page application (ADR 028).
package web

import (
	"embed"
	"io/fs"
)

// dist/.gitkeep is committed so the directive compiles before the first Vite build.
//
//go:embed all:dist
var files embed.FS

// Dist returns the contents of web/dist.
func Dist() fs.FS {
	dist, err := fs.Sub(files, "dist")
	if err != nil {
		// fs.Sub fails only on an invalid directory name; "dist" is a constant valid one.
		panic(err)
	}

	return dist
}

//go:embed src/navigation/navigation-map.json
var navigationMap []byte

// NavigationMap returns the screens the assistant links to (spec 9).
func NavigationMap() []byte { return navigationMap }

//go:embed src/features/help/content
var helpContent embed.FS

// HelpPages returns the pages of the help screen, <language>/<page>.md, and the passages of the
// regions, regions/<REGION>/<language>/<page>.md: the assistant answers from them.
func HelpPages() fs.FS {
	pages, err := fs.Sub(helpContent, "src/features/help/content")
	if err != nil {
		// fs.Sub fails only on an invalid directory name; the constant is a valid one.
		panic(err)
	}

	return pages
}

//go:embed src/features/calculators/model/address-keys.json
var calculatorKeys []byte

// CalculatorKeys returns the address keys of each calculator, the table the assistant validates
// the inputs of a link against.
func CalculatorKeys() []byte { return calculatorKeys }
