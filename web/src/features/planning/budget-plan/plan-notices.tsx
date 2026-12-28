import {
  Alert,
  AlertActions,
  AlertContent,
  AlertDescription,
} from "@slotted/react/alert";
import { Button } from "@slotted/react/button";

import { useT } from "@/i18n/i18n-provider";

interface PlanNoticesProps {
  hidden: boolean;
  onShowAmounts: () => void;
}

// What the plan cannot do now: amounts hidden by privacy mode are not edited.
export function PlanNotices({ hidden, onShowAmounts }: PlanNoticesProps) {
  const t = useT();

  if (!hidden) return null;

  return (
    <Alert tone="info">
      <AlertContent>
        <AlertDescription>{t("plan.privacy")}</AlertDescription>
      </AlertContent>
      <AlertActions>
        <Button onClick={onShowAmounts}>{t("plan.showAmounts")}</Button>
      </AlertActions>
    </Alert>
  );
}
