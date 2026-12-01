import { Inline } from "@slotted/react/inline";
import { Stack } from "@slotted/react/stack";
import { Text } from "@slotted/react/typography";
import type { ReactNode } from "react";

import { useAccountYield } from "@/features/portfolio/account-yield/use-account-yield";
import { yieldLine } from "@/features/portfolio/model/yield-figures";
import { shiftDate } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useAmountTone } from "@/ui/money/amount-tone";

// The days of the window, the 90 that end at the date of the balance sheet.
const WINDOW_DAYS = 90;

// Between the parts of the second line, and between the figure and the day on a phone row.
const SEPARATOR = "·";

// Around the separator of a reason, which wraps: no break opportunity beside the separator.
const GLUED_SEPARATOR = "\u00A0·\u00A0";

interface AccountYieldProps {
  accountId: string;
  // The last day of the window: the date of the balance sheet.
  date: string;
  // A phone row: one line, in the smaller size of its description line.
  compact?: boolean;
  // The size and the side of a compact line, for a row that sets its own type and puts the line
  // under the name (spec 2026-12-01-phone-accounts-design, PA6).
  compactSize?: "xs" | "md";
  compactAlign?: "start" | "end";
  // What stands in the place of the yield when there is none to say, so a row's line is never
  // empty (spec 2026-12-01-phone-accounts-design, PA10).
  fallback?: ReactNode;
}

// The yield of an account over the 90 days of its balance trend (amendment A208 R8, R17, R21,
// R23): two lines, right-aligned. The first is the figure, in the danger tone when negative. The
// second, muted, joins with a separator the index it is read against, the day a late start
// begins from and "aprox." for a return valued with an old quote (RR7), or states why there is no
// figure; only a reason wraps. A phone row keeps the figure, the day and "aprox." on one line that
// never wraps; a reason alone is truncated to one line, whole in the document.
export function AccountYield({
  accountId,
  date,
  compact = false,
  compactSize = "xs",
  compactAlign = "end",
  fallback = null,
}: AccountYieldProps) {
  const t = useT();
  const amountTone = useAmountTone();
  const [tag] = useAppLocale();
  const windowStart = shiftDate(date, 1 - WINDOW_DAYS);
  const report = useAccountYield(accountId, windowStart, date);

  const line =
    report === undefined ? undefined : yieldLine(report, t, tag, windowStart);
  if (line === undefined) return fallback;

  const approx =
    (report?.stale_prices?.length ?? 0) > 0
      ? t("portfolio.stalePrices.short")
      : undefined;

  const size = compact ? compactSize : "sm";
  const tone = amountTone("result", line.negative ? "out" : "in");

  if (compact && line.primary === undefined) {
    return (
      <Text size={size} tone="muted" truncate>
        {line.secondary}
      </Text>
    );
  }

  if (compact) {
    const tail = [line.since, approx].filter((part) => part !== undefined);

    return (
      <Inline gap={2} justify={compactAlign} wrap="nowrap">
        <Text size={size} tone={tone} numeric="tabular" wrap="nowrap">
          {line.primary}
        </Text>

        {tail.length > 0 && (
          <Text size={size} tone="muted" numeric="tabular" wrap="nowrap">
            {[SEPARATOR, tail.join(` ${SEPARATOR} `)].join(" ")}
          </Text>
        )}
      </Inline>
    );
  }

  const separator = line.reason === true ? GLUED_SEPARATOR : ` ${SEPARATOR} `;
  const second = [line.secondary, line.since, approx]
    .filter((part) => part !== undefined)
    .join(separator);

  return (
    <Stack gap={0} align="end">
      {line.primary !== undefined && (
        <Text size={size} tone={tone} numeric="tabular" wrap="nowrap">
          {line.primary}
        </Text>
      )}

      {second !== "" && (
        <Text
          size={size}
          tone="muted"
          numeric="tabular"
          wrap={line.reason === true ? undefined : "nowrap"}
        >
          {second}
        </Text>
      )}
    </Stack>
  );
}
