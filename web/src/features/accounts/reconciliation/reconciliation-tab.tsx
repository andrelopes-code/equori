import { Button } from "@slotted/react/button";
import { Card, CardActions, CardBody, CardHeader } from "@slotted/react/card";
import { Stack } from "@slotted/react/stack";
import { Heading, Text } from "@slotted/react/typography";
import { useNavigate } from "@tanstack/react-router";

import type { components } from "@/api/schema.gen";
import { AssertionDialog } from "@/features/accounts/reconciliation/assertion-dialog";
import { AssertionHistory } from "@/features/accounts/reconciliation/assertion-history";
import { AssertionOutcomeAlert } from "@/features/accounts/reconciliation/assertion-outcome-alert";
import { assertionOutcome } from "@/features/accounts/reconciliation/assertion-result";
import type { AccountSearch } from "@/features/accounts/model/account-search";
import { OpenDifferenceAlert } from "@/features/accounts/reconciliation/open-difference-alert";
import { UnconfirmedTable } from "@/features/accounts/reconciliation/unconfirmed-table";
import { useSettleDifference } from "@/features/accounts/reconciliation/use-settle-difference";
import { HelpLink } from "@/features/help";
import { formatDate } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { Presence } from "@/ui/dialogs/presence";

type Account = components["schemas"]["Account"];

// F6: the institution's balance against the ledger's, the difference that waits and the two ways
// to close it, the balances recorded so far, and the entries no institution line confirmed.
export function ReconciliationTab({
  account,
  search,
  scale,
}: {
  account: Account;
  search: AccountSearch;
  scale: (code: string) => number;
}) {
  const t = useT();
  const [locale] = useAppLocale();
  const navigate = useNavigate();
  const { last, open, outcome, setOutcome, remains, pending, settle } =
    useSettleDifference(account.id, scale);

  const setForm = (on: boolean) => {
    void navigate({
      to: "/accounts/$id",
      params: { id: account.id },
      search: (() => {
        const next: AccountSearch = { ...search };
        delete next.assert;
        return on ? { ...next, assert: true as const } : next;
      })(),
    });
  };

  return (
    <Stack gap={8}>
      <Card>
        <CardHeader>
          <Heading level={2} size="md">
            {t("reconciliation.title")}
          </Heading>
          <Text size="sm" tone="muted">
            {last === undefined
              ? t("reconciliation.never")
              : t("reconciliation.lastOn", {
                  date: formatDate(last, locale),
                })}
          </Text>
          <CardActions>
            <HelpLink page="check-balance" />
            <Button
              variant="outline"
              onClick={() => {
                setOutcome(null);
                setForm(true);
              }}
            >
              {t("reconciliation.record")}
            </Button>
          </CardActions>
        </CardHeader>

        {(outcome !== null || open !== undefined) && (
          <CardBody>
            <Stack gap={4}>
              {outcome !== null && (
                <AssertionOutcomeAlert outcome={outcome} scale={scale} />
              )}
              {open !== undefined && (
                <OpenDifferenceAlert
                  open={open}
                  remains={remains}
                  pending={pending}
                  scale={scale}
                  onSettle={settle}
                />
              )}
            </Stack>
          </CardBody>
        )}
      </Card>

      <AssertionHistory accountId={account.id} scale={scale} />
      <UnconfirmedTable accountId={account.id} scale={scale} />
      <Presence value={search.assert === true ? true : undefined}>
        {() => (
          <AssertionDialog
            account={account}
            scale={scale(account.currency)}
            onCancel={() => {
              setForm(false);
            }}
            onDone={(result) => {
              setOutcome(assertionOutcome(result));
              setForm(false);
            }}
          />
        )}
      </Presence>
    </Stack>
  );
}
