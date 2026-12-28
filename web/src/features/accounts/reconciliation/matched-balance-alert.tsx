import {
  Alert,
  AlertActions,
  AlertContent,
  AlertDescription,
  AlertTitle,
} from "@slotted/react/alert";
import { Button } from "@slotted/react/button";

import { formatDate } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";

interface MatchedBalanceAlertProps {
  date: string;
  remains: string | null;
  pending: boolean;
  onReconcile: () => void;
}

// A recorded balance that matches and is not reconciled, as after an unlock: one step closes it.
export function MatchedBalanceAlert({
  date,
  remains,
  pending,
  onReconcile,
}: MatchedBalanceAlertProps) {
  const t = useT();
  const [locale] = useAppLocale();

  return (
    <Alert tone="info">
      <AlertContent>
        <AlertTitle>
          {t("reconciliation.matches", { date: formatDate(date, locale) })}
        </AlertTitle>
        <AlertDescription>
          {remains ?? t("reconciliation.matchesHint")}
        </AlertDescription>
      </AlertContent>

      <AlertActions>
        <Button loading={pending} onClick={onReconcile}>
          {t("reconciliation.resolve.matches")}
        </Button>
      </AlertActions>
    </Alert>
  );
}
