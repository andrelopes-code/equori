import { extendTheme } from "@slotted/theme";
import defaultTheme from "@slotted/themes/default";

import { overlayItemRules } from "./overlay-items.ts";
import { surfaceVariants } from "./surface-variants.ts";

// A total closes its table with one rule in the softened rule colour; the double rule of a
// ledger sheet read as a heavy line (owner review item 17).
const summaryRule = `
[data-ui="table"] [data-part="summary"] [data-part="row"]:first-child [data-part="cell"],
[data-ui="table"] [data-part="summary"] [data-part="row"]:first-child [data-part="row-header"] {
  border-block-start: var(--slotted-border-width-thin) solid var(--slotted-table-border-color-strong);
  font-weight: var(--slotted-font-weight-medium);
}
`;

// The family's current edge frames the whole link; the sheet underlines it instead.
const currentDestinationRule = `
[data-ui="top-navigation"] [data-part="list"] [data-part="link"][data-current] {
  box-shadow: inset 0 calc(var(--slotted-border-width-thick) * -1) 0 var(--slotted-text);
  border-radius: 0;
}

[data-ui="top-navigation"] [data-part="name"] {
  color: var(--slotted-text);
}
`;

// Owner review of 2026-11-02: the choices of a question stood against its description (0.375rem,
// the family's gap between a legend and its choices). A group's description and error are inline
// messages; the choices stand 1rem below them.
const questionChoicesRule = `
[data-ui="field-group"] > [data-ui="inline-message"] + [data-part="content"] {
  margin-block-start: var(--slotted-space-6);
}
`;

// Owner review of 2026-11-03: an empty or failed region spoke louder than the page around it. Its
// title reads at the body size, and the page-wide one a step above; the inline one keeps its own
// small size.
const resultStateRule = `
[data-ui="result-state"] {
  --slotted-result-state-title-font-size: var(--slotted-font-size-md);
}

[data-ui="result-state"][data-reach="page"] {
  --slotted-result-state-title-font-size: var(--slotted-font-size-lg);
}

[data-ui="result-state"][data-reach="inline"] {
  --slotted-result-state-title-font-size: var(--slotted-font-size-sm);
}
`;

// Owner review of 2026-11-02 (trial): a section title spaced further from the fields read as a
// label, and a change of background does not show where the page has the same background. The
// section reserves a bar in the gutter, transparent at rest, so the content stays aligned with
// the page. Under the pointer or holding the focus, the bar takes the accent colour; the title
// keeps its colour (owner review, 2026-11-02).
const sectionRule = `
[data-ui="field-group"][data-kind="section"] {
  margin-inline-start: calc(var(--slotted-space-6) * -1);
  padding-inline-start: calc(var(--slotted-space-6) - var(--slotted-border-width-thick) * 1.5);
  border-inline-start: calc(var(--slotted-border-width-thick) * 1.5) solid transparent;
  transition: border-color var(--slotted-duration-short) var(--slotted-easing-standard);
}

[data-ui="field-group"][data-kind="section"]:is(:hover, :focus-within) {
  border-inline-start-color: var(--slotted-tone-accent-solid);
}

/* Inside a card the gutter is the card's own padding (space-6): a full outdent puts the bar on
   the card's edge. Half the outdent leaves the bar 8 px from the edge (owner review, 2026-11-18). */
[data-ui="card"] [data-ui="field-group"][data-kind="section"] {
  margin-inline-start: calc(var(--slotted-space-4) * -1);
  padding-inline-start: calc(var(--slotted-space-4) - var(--slotted-border-width-thick) * 1.5);
}
`;

// A light palette dims the page less: the material already sets it apart.
const paletteScrimRule = `
&[data-slotted-scheme="light"] [data-ui="dialog"]:has([data-ui="command-palette"]) {
  --slotted-dialog-scrim: color-mix(in srgb, var(--slotted-scrim) 30%, transparent);
}
`;

const highContrastScrimRule = `
&[data-slotted-scheme="high-contrast"] :is([data-ui="dialog"], [data-ui="drawer"], [data-ui="popover"]) {
  --slotted-dialog-scrim-backdrop-filter: none;
  --slotted-drawer-scrim-backdrop-filter: none;
}
`;

const defaultDark = defaultTheme.recipe.dark;

// The default turns the dark accent edge and text 10 to 13 degrees toward blue and lifts them to
// a pastel; the indigo keeps its own hue and more of its chroma. The default's bounds stay, so the
// contrast floor still holds.
const indigoKept = (token: string, offset: number, scale: number) => {
  const derivation = defaultDark[token];
  if (!derivation || !("seed" in derivation))
    throw new Error(`${token} is not a seed derivation`);
  return { ...derivation, l: { offset }, c: { scale, max: 0.25 }, h: 0 };
};

// The cap leaves room for a saturated tone (settings, appearance): at 0.03 a red ground read as
// black. The graphite seed scales to under 0.008 and never reaches it.
const darkNeutral = (l: number) => ({
  seed: "neutral" as const,
  l,
  c: { scale: 0.22, max: 0.08 },
});

// A table is lines on the page, so its header surface is transparent. A header pinned to the top
// has rows passing under it, and takes the ground the table stands on.
const stickyHeaderRule = `
[data-ui="table"][data-sticky-header] {
  --slotted-table-header-surface: var(--slotted-ground);
}
`;

// A tag's text stands 2 px further from its border than the family's default at each size; the
// height stays.
const tagInsetRule = `
[data-ui="tag"] {
  --slotted-tag-inset-inline: calc(var(--slotted-space-4) + var(--slotted-space-1));
}

[data-ui="tag"][data-size="sm"] {
  --slotted-tag-inset-inline: var(--slotted-space-4);
}

[data-ui="tag"][data-size="lg"] {
  --slotted-tag-inset-inline: calc(var(--slotted-space-5) + var(--slotted-space-1));
}
`;

// A long list (150 currencies) in a select or a picker stops at 20 rem, 8 to 9 rows, and scrolls
// inside. The overlay token is not set on the root or on a menu: a popover, such as the calendar of
// a date field, and a menu of actions, such as the account menu, would read it too and clip
// their content.
const listHeightRule = `
[data-ui="select"],
[data-ui="multi-select"],
[data-ui="entity-picker"] {
  --slotted-overlay-max-block-size: 20rem;
}
`;

// Workaround for Slotted issue #238: on a touch screen the chart header lifts its actions by
// half of --slotted-control-height-sm (44 px there), while a small control has drawn at the fine
// height since #232, so a small segmented control met the card's top edge; and the chart draws
// its own buttons at 44 px. In a chart the small height is the fine one, and its own buttons keep
// the comfortable target through an extension that takes no layout space.
const chartHeaderRule = `
[data-ui="chart"] {
  --slotted-control-height-sm: var(--slotted-control-fine-height-sm);
}

@media (pointer: coarse) {
  [data-ui="chart"] [data-part="zoom-reset"],
  [data-ui="chart"] [data-part="menu-trigger"] {
    position: relative;
    block-size: var(--slotted-control-fine-height-sm);
    inline-size: var(--slotted-control-fine-height-sm);
  }

  [data-ui="chart"] [data-part="zoom-reset"]::after,
  [data-ui="chart"] [data-part="menu-trigger"]::after {
    content: "";
    position: absolute;
    inset: calc((var(--slotted-control-fine-height-sm) - var(--slotted-target-comfortable)) / 2);
  }
}
`;

// Workaround for Slotted issue #249: the chart header keeps its actions on the title's line, so
// on a phone a range control cannot take the card's width. Below 600 px of page a segmented
// control in the actions takes a row of its own under the title, without the margin that centres
// it on the title's line.
// Workaround for Slotted issue #250: the filter bar draws its builder and the sheet's footer at
// size sm, which a touch screen draws at the fine height (26 px), so the sheet's controls stood at
// half the page's 40 px. In the sheet a small control takes the step of the page's controls.
const filterSheetRule = `
@media (pointer: coarse) {
  [data-ui="drawer"]:has([data-ui="filter-bar"][data-part="builder"]) {
    --slotted-control-fine-height-sm: var(--slotted-control-height-md);
    --slotted-control-height-sm: var(--slotted-control-height-md);
    --slotted-control-padding-inline-sm: var(--slotted-control-padding-inline-md);
    --slotted-control-font-size-sm: var(--slotted-control-font-size-md);
    --slotted-control-icon-size-sm: var(--slotted-control-icon-size-md);
  }
}
`;

// Workaround for Slotted issue #252: in the narrow builder the rule summary takes the first of two
// columns, so its hover and pressed fill stopped at the chevron with a rounded end beside the
// remove button. The summary spans the line and keeps the remove column (the bar's md height) as
// padding; the remove button, positioned and later in the DOM, paints above it. An open rule's
// summary is the head of its box, so its fill keeps the rounding only on the box's top corners.
const filterRuleSummaryRule = `
[data-ui="filter-bar"][data-part="builder"] [data-part="rule-summary"] {
  grid-column: 1 / -1;
  padding-inline-end: var(--slotted-control-height-md);
}

[data-ui="filter-bar"][data-part="builder"] [data-part="rule"][data-expanded] > [data-part="rule-summary"] {
  border-end-start-radius: 0;
  border-end-end-radius: 0;
}
`;

const chartActionsRowRule = `
@container slotted-page (max-width: 599px) {
  [data-ui="chart"] > [data-part="header"]:has(> [data-part="actions"] > [data-ui="segmented-control"]) {
    flex-wrap: wrap;
    row-gap: var(--slotted-space-4);
  }

  [data-ui="chart"] > [data-part="header"]:has(> [data-part="actions"] > [data-ui="segmented-control"]) > [data-part="actions"] {
    order: 1;
    flex-basis: 100%;
    margin-block: 0;
  }
}
`;

// A bottom sheet slides in 480 ms and out in 260 ms; 240 ms and 280 ms read abrupt on the way in.
// Workaround for Slotted issue #262: the sheet of a popover, menu, select or picker reads the
// drawer's slide tokens and no sheet token exists, so the rule names every sheet presentation.
// Review on Slotted issue #262: the reduced-motion preference (theme/motion.ts) sets only
// --slotted-duration-*, so these two durations stay at 480 and 260 ms under it; the sheet tokens
// that replace them should follow that preference.
const sheetSlideRule = `
[data-ui="drawer"][data-mode="overlay"][data-side="bottom"][data-drag],
[data-presentation="sheet"] {
  --slotted-drawer-slide-duration: 480ms;
  --slotted-drawer-slide-exit-duration: 260ms;
}
`;

// Workaround for Slotted issue #263: a plain disclosure paints no chrome and still insets its
// panel content by the control padding, so a card inside stood narrower than the cards beside it.
// The trigger keeps its padding for its hover fill; a start toggle keeps the label's indent.
const plainCollapsibleRule = `
[data-ui="collapsible"][data-variant="plain"]:not([data-toggle-placement="start"]) > [data-part="panel"] > [data-part="content"] {
  padding-inline: 0;
}
`;

export default extendTheme(
  defaultTheme,
  {
    seeds: {
      accent: "#7c6cff",
      // Graphite carrying the accent's hue at a chroma the surfaces scale down to under 0.008.
      neutral: "#6f6f86",
      warning: "#facc15",
      danger: "#f87171",
    },
    // The dark ground sits near black. The page steps 0.025 above the sunken layer and a card or a
    // menu 0.015 above the page: it reads apart without standing out (owner review, 2026-10-21).
    recipe: {
      ...defaultTheme.recipe,
      dark: {
        ...defaultDark,
        "--slotted-tone-accent-border": indigoKept(
          "--slotted-tone-accent-border",
          0.1,
          0.9,
        ),
        "--slotted-tone-accent-text": indigoKept(
          "--slotted-tone-accent-text",
          0.17,
          0.7,
        ),
        "--slotted-surface-sunken": darkNeutral(0.13),
        "--slotted-surface": darkNeutral(0.155),
        "--slotted-surface-raised": darkNeutral(0.2),
        "--slotted-border-subtle": {
          seed: "neutral",
          l: 0.275,
          c: { scale: 0.22, max: 0.051 },
        },
        "--slotted-control-border-color": {
          seed: "neutral",
          l: 0.36,
          c: { scale: 0.332, max: 0.06 },
        },
        "--slotted-disabled-background": darkNeutral(0.19),
        "--slotted-disabled-border": {
          seed: "neutral",
          l: 0.25,
          c: { scale: 0.22, max: 0.046 },
        },
        "--slotted-text-inverse": darkNeutral(0.155),
      },
    },
    // Series take eight hues at one OKLCH lightness per scheme (0.66 dark, 0.58 light), indigo
    // first, so no slot outweighs another and each sits beside the accent.
    schemes: {
      dark: {
        "--slotted-data-1": "#8a82e9",
        "--slotted-data-2": "#cb7f00",
        "--slotted-data-3": "#00a8a8",
        "--slotted-data-4": "#de6674",
        "--slotted-data-5": "#069ce4",
        "--slotted-data-6": "#68a63f",
        "--slotted-data-7": "#c46dbd",
        "--slotted-data-8": "#db703b",
      },
      light: {
        // Set by owner review (2026-10-21): the material reads white over the light page.
        "--slotted-surface-material":
          "color-mix(in oklab, var(--slotted-surface) 84%, transparent)",
        "--slotted-data-1": "#7368d4",
        "--slotted-data-2": "#b46400",
        "--slotted-data-3": "#009597",
        "--slotted-data-4": "#c6495b",
        "--slotted-data-5": "#0083ce",
        "--slotted-data-6": "#4d8e16",
        "--slotted-data-7": "#ad51a7",
        "--slotted-data-8": "#c4530f",
      },
    },
    variants: surfaceVariants,
    base: {
      // The steps above the body text read large for what they head: an empty region, a dialog,
      // a section and the figure of a card spoke louder than the page around them. Each step from
      // lg up moves one size down; the order of the scale stays.
      "--slotted-font-size-lg": "0.9375rem",
      "--slotted-font-size-xl": "1rem",
      "--slotted-font-size-2xl": "1.125rem",
      "--slotted-font-size-3xl": "1.25rem",
      "--slotted-font-size-4xl": "1.75rem",
      // The default scale reads loose at the 12 to 18 px of an interface: a description that wraps
      // showed a gap between its lines. Text keeps the pair of its size, closer to 1.3.
      "--slotted-line-height-xs": "1.25",
      "--slotted-line-height-sm": "1.3",
      "--slotted-line-height-md": "1.3",
      "--slotted-line-height-lg": "1.3",
      "--slotted-line-height-xl": "1.3",
      "--slotted-line-height-2xl": "1.25",
      "--slotted-line-height-3xl": "1.2",
      "--slotted-line-height-4xl": "1.15",
      "--slotted-control-shadow-focus-geometry": "0 0 0 0",
      // A focused field draws its ring over its own edge; a button keeps the gap that separates
      // its ring from a solid fill of the same hue.
      "--slotted-control-focus-ring-offset":
        "calc(var(--slotted-control-border-width) * -1)",
    },
    // Destinations read muted, the current one in the full text colour over the bar's own
    // ground, underlined.
    components: {
      // A question's description or error stands 0.5rem under its legend. A field's own message
      // follows --slotted-field-row-gap.
      "--slotted-field-group-message-gap": "var(--slotted-space-4)",
      // Two fields stand 1.5rem apart, so a label reads with the control under it; two sections
      // stand 2.5rem apart, the rule under each legend marking the topic (owner review,
      // 2026-11-02).
      "--slotted-form-field-gap": "var(--slotted-space-8)",
      "--slotted-form-section-gap": "var(--slotted-space-10)",
      // Owner review of 2026-11-13: a section's title and description read as one unit, and the
      // body stands clear of both, 16 px under the description against about 5 px under the title.
      "--slotted-section-gap": "var(--slotted-space-6)",
      "--slotted-section-description-gap": "0",
      // A phone page keeps 16 px between the screen edge and the content, the margin of the
      // platforms (spec 2026-11-21-mobile-statement, MS1).
      "--slotted-page-inset-compact": "var(--slotted-space-6)",
      "--slotted-top-navigation-color": "var(--slotted-text-muted)",
      "--slotted-top-navigation-current-color": "var(--slotted-text)",
      "--slotted-top-navigation-current-background": "transparent",
      // A table is lines on the page, not a surface over it.
      "--slotted-table-surface": "transparent",
      "--slotted-table-header-surface": "transparent",
      // The rule under a header and over a total stands halfway between a row's rule and the
      // strong border: the strong border read as a heavy line (owner review item 17).
      "--slotted-table-border-color-strong":
        "color-mix(in oklch, var(--slotted-border-subtle) 50%, var(--slotted-border-strong))",
      "--slotted-data-grid-border-color-strong":
        "var(--slotted-table-border-color-strong)",
      // A saved value is not a state: choosing one keeps the field's own surface instead of the
      // library's accent tint.
      "--slotted-text-field-autofill-background":
        "var(--slotted-control-surface)",
      "--slotted-combobox-autofill-background":
        "var(--slotted-control-surface)",
      "--slotted-multi-select-autofill-background":
        "var(--slotted-control-surface)",
      "--slotted-entity-picker-autofill-background":
        "var(--slotted-control-surface)",
      "--slotted-tags-input-autofill-background":
        "var(--slotted-control-surface)",
      "--slotted-otp-input-autofill-background":
        "var(--slotted-control-surface)",
      // The bars held at the bottom edge are materials, as the header is at the top.
      "--slotted-page-footer-background": "var(--slotted-surface-material)",
      "--slotted-page-footer-backdrop-filter":
        "var(--slotted-material-backdrop)",
      "--slotted-detail-panel-footer-background":
        "var(--slotted-surface-material)",
      "--slotted-detail-panel-footer-backdrop-filter":
        "var(--slotted-material-backdrop)",
      // The palette floats over the page as a material; its footer keeps a tint of the sunken
      // layer instead of an opaque band across the glass.
      "--slotted-command-palette-surface": "var(--slotted-surface-material)",
      "--slotted-command-palette-backdrop-filter":
        "var(--slotted-material-backdrop)",
      // The page blurs under a modal dialog or drawer.
      "--slotted-dialog-scrim-backdrop-filter": "blur(6px)",
      "--slotted-drawer-scrim-backdrop-filter": "blur(6px)",
      // A widget's help note is a few sentences; the family's 20rem wraps it into a tall column.
      "--slotted-dashboard-grid-help-measure": "24rem",
      // Owner review of 2026-11-15: the line boxes of the title and of the description already stand
      // apart by the leading of their fonts; the header's 0.25rem row gap on top read as a hole.
      "--slotted-card-header-gap": "0",
      "--slotted-chart-header-gap": "0",
      "--slotted-list-item-body-gap": "0",
      "--slotted-stepper-description-gap": "0",
      "--slotted-toast-surface": "var(--slotted-surface-material)",
      "--slotted-toast-backdrop-filter": "var(--slotted-material-backdrop)",
      "--slotted-command-palette-footer-surface":
        "color-mix(in oklab, var(--slotted-surface-sunken) 50%, transparent)",
    },
    rules: [
      summaryRule,
      currentDestinationRule,
      questionChoicesRule,
      sectionRule,
      resultStateRule,
      paletteScrimRule,
      highContrastScrimRule,
      sheetSlideRule,
      tagInsetRule,
      listHeightRule,
      stickyHeaderRule,
      chartHeaderRule,
      chartActionsRowRule,
      filterSheetRule,
      filterRuleSummaryRule,
      plainCollapsibleRule,
      ...overlayItemRules,
    ],
  },
  { name: "equori" },
);
