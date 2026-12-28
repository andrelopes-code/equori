package toolapi

import (
	"context"

	"github.com/andrelopes-code/equori/internal/assistant/guide"
	"github.com/andrelopes-code/equori/internal/platform/tool"
)

type getHelpTopic string

func (getHelpTopic) Values() []string { return guide.Topics() }

type getHelpIn struct {
	Topic getHelpTopic `json:"topic" jsonschema:"article to return"`
}

type helpScreen struct {
	Path   string   `json:"path"   jsonschema:"route of the screen; a $name segment stands for an ID"`
	Screen string   `json:"screen" jsonschema:"English name of the screen"`
	Tasks  []string `json:"tasks"  jsonschema:"what is done there"`
}

type getHelpOut struct {
	Topic     string       `json:"topic"`
	Article   string       `json:"article"    jsonschema:"Markdown text of the article"`
	HelpPages []guide.Page `json:"help_pages" jsonschema:"pages of the Help screen on the topic; they define the labels and marks the user's screens show"`
	Screens   []helpScreen `json:"screens"    jsonschema:"screens of the topic; empty when the topic has none"`
}

func getHelp(screens []guide.Screen, pages HelpPages) tool.Tool {
	return tool.New(tool.Spec{
		Name:        "get_help",
		Description: "Returns an article of the equori guide and its help pages: a concept, how a task is done, its screens and their paths. Use it for how-to and where-is questions, for what a label on a screen means, for concepts such as reconciliation, for the fields and values a tool takes, before a write whose facts are not all known, and for tasks you cannot do, such as adding bank credentials. Do not use it for the book's data: other tools return it. Topics:\n" + guide.Index(),
		Effect:      tool.ReadOnly,
		Idempotent:  true,
	}, func(ctx context.Context, booksID int64, in getHelpIn) (getHelpOut, error) {
		article, ok := guide.Article(string(in.Topic))
		if !ok {
			return getHelpOut{}, tool.InvalidArgument("topic", "is not an article of the guide")
		}

		help, err := pages(ctx, booksID, string(in.Topic))
		if err != nil {
			return getHelpOut{}, err
		}

		out := getHelpOut{
			Topic:     string(in.Topic),
			Article:   article,
			HelpPages: help,
			Screens:   []helpScreen{},
		}
		for _, s := range screens {
			for _, topic := range s.Topics {
				if topic == string(in.Topic) {
					out.Screens = append(
						out.Screens,
						helpScreen{Path: s.Path, Screen: s.Screen, Tasks: s.Tasks},
					)

					break
				}
			}
		}

		return out, nil
	})
}
