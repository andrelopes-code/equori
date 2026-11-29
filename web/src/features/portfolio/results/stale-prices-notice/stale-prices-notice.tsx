import {
  Alert,
  AlertContent,
  AlertDescription,
  AlertTitle,
} from "@slotted/react/alert";
import { Stack } from "@slotted/react/stack";
import { Text } from "@slotted/react/typography";

import type { components } from "@/api/schema.gen";
import { formatDate, numberFormatter } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";

type StalePrice = components["schemas"]["ReturnStalePrice"];

// RR4: the most items listed by name; the others are counted.
const maxShown = 5;

export interface StalePricesNoticeProps {
  stale: StalePrice[];
}

// RR4: the assets whose quote was older than 7 days on a date the period valued.
export function StalePricesNotice({ stale }: StalePricesNoticeProps) {
  const t = useT();
  const [tag] = useAppLocale();

  if (stale.length === 0) return null;

  const shown = stale.slice(0, maxShown);
  const rest = stale.length - shown.length;
  const key =
    stale.length === 1
      ? "portfolio.stalePrices.one"
      : "portfolio.stalePrices.other";

  return (
    <Alert tone="warning" live="polite">
      <AlertContent>
        <AlertTitle>{t("portfolio.stalePrices.title")}</AlertTitle>

        <AlertDescription>
          {t(key, { count: numberFormatter(tag).format(stale.length) })}
        </AlertDescription>

        <Stack gap={1}>
          {shown.map((s) => (
            <Text key={s.instrument} size="sm">
              {t("portfolio.stalePrices.item", {
                instrument: s.instrument,
                pricedOn: formatDate(s.priced_on, tag),
                valuedOn: formatDate(s.valued_on, tag),
              })}
            </Text>
          ))}

          {rest > 0 && (
            <Text size="sm">
              {t("portfolio.stalePrices.rest", {
                rest: numberFormatter(tag).format(rest),
              })}
            </Text>
          )}
        </Stack>
      </AlertContent>
    </Alert>
  );
}
