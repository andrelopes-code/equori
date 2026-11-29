import { Text } from "@slotted/react/typography";

import type { components } from "@/api/schema.gen";
import { formatDate, numberFormatter } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { HelpPopover } from "@/ui/display/help-popover";

type StalePrice = components["schemas"]["ReturnStalePrice"];

// RR4: the most items listed by name; the others are counted.
const maxShown = 5;

// Between the period and the words, as between the parts of a muted line.
const SEPARATOR = " · ";

export interface ApproximateMarkProps {
  stale: StalePrice[];
}

// RR4: " · Rendimento aproximado" after the period of the return block, in the muted tone of the
// line, and a help that names the assets whose quote was older than 7 days on a date the period
// valued. No alert: an approximate return is a fact about the figure, not a failure.
export function ApproximateMark({ stale }: ApproximateMarkProps) {
  const t = useT();
  const [tag] = useAppLocale();

  if (stale.length === 0) return null;

  const shown = stale.slice(0, maxShown);
  const rest = stale.length - shown.length;
  const count = numberFormatter(tag).format(stale.length);
  const key =
    stale.length === 1
      ? "portfolio.stalePrices.one"
      : "portfolio.stalePrices.other";

  return (
    <>
      {SEPARATOR}
      {t("portfolio.stalePrices.title")}{" "}
      <HelpPopover label={t("portfolio.stalePrices.about")}>
        <Text size="sm">{t(key, { count })}</Text>

        {shown.map((s) => (
          <Text key={s.instrument} size="sm" tone="muted">
            {t("portfolio.stalePrices.item", {
              instrument: s.instrument,
              pricedOn: formatDate(s.priced_on, tag),
              valuedOn: formatDate(s.valued_on, tag),
            })}
          </Text>
        ))}

        {rest > 0 && (
          <Text size="sm" tone="muted">
            {t("portfolio.stalePrices.rest", {
              rest: numberFormatter(tag).format(rest),
            })}
          </Text>
        )}
      </HelpPopover>
    </>
  );
}
