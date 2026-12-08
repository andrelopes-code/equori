import {
  DescriptionList,
  DescriptionListDescription,
  DescriptionListItem,
  DescriptionListTerm,
} from "@slotted/react/description-list";
import { Stack } from "@slotted/react/stack";
import { Text } from "@slotted/react/typography";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useApi } from "@/api/api-context";
import type { components } from "@/api/schema.gen";
import { balanceQuery } from "@/features/accounts/api";
import { previewAssertion } from "@/features/accounts/reconciliation/assertion-preview";
import type { AssertionPreview } from "@/features/accounts/reconciliation/assertion-preview";
import type { MessageKey } from "@/i18n/catalog.en";
import { formatDate } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

type Account = components["schemas"]["Account"];

const outcomeLabel: Record<AssertionPreview["kind"], MessageKey> = {
  reconciled: "reconciliation.preview.reconciled",
  yield: "reconciliation.preview.yield",
  open: "reconciliation.preview.open",
};

interface AssertionDifferenceProps {
  account: Account;
  date: string;
  asserted: number;
  scale: number;
}

// The settled balance on the date beside the typed one, and what the comparison will record, before
// the owner submits.
export function AssertionDifference({
  account,
  date,
  asserted,
  scale,
}: AssertionDifferenceProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const api = useApi();
  const fmt = useMoneyFormat();
  const balance = useQuery({
    ...balanceQuery(api, account.id, date, "settled"),
    placeholderData: keepPreviousData,
  });

  if (balance.data === undefined) return null;

  const owed = account.class === "liability";
  const settled = balance.data.balance.amount;
  const preview = previewAssertion(asserted, settled, account.yield_mode);
  const money = (amount: number) =>
    fmt.money({ amount, currency: account.currency }, scale);

  return (
    <Stack gap={2}>
      <DescriptionList variant="ruled">
        <DescriptionListItem>
          <DescriptionListTerm>
            {t(
              owed
                ? "reconciliation.preview.owed"
                : "reconciliation.preview.settled",
              { date: formatDate(date, locale) },
            )}
          </DescriptionListTerm>
          <DescriptionListDescription>
            <Text size="sm" align="end" numeric="tabular">
              {money(owed ? -settled : settled)}
            </Text>
          </DescriptionListDescription>
        </DescriptionListItem>

        <DescriptionListItem>
          <DescriptionListTerm>
            {t("reconciliation.preview.difference")}
          </DescriptionListTerm>
          <DescriptionListDescription>
            <Text size="sm" align="end" numeric="tabular">
              {money(preview.difference)}
            </Text>
          </DescriptionListDescription>
        </DescriptionListItem>
      </DescriptionList>
      <Text size="sm" tone="muted">
        {t(outcomeLabel[preview.kind])}
      </Text>
    </Stack>
  );
}
