import { Button } from "@slotted/react/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@slotted/react/dialog";
import { useState } from "react";

import { errorText } from "@/api/problem";
import type { components } from "@/api/schema.gen";
import { useUpdateScheduleMatching } from "@/features/planning/api";
import { BrokerageField } from "@/features/planning/schedule-fields/brokerage-field";
import { useT } from "@/i18n/i18n-provider";
import { FormLayout } from "@/ui/form-layout/form-layout";
import { FormNotice } from "@/ui/form-layout/form-notice";
import { useOverlayOpen } from "@/ui/dialogs/use-overlay-open";
import { useStableCallback } from "@/ui/runtime/use-stable-callback";

type Schedule = components["schemas"]["Schedule"];

interface BrokerageDialogProps {
  schedule: Schedule;
  onDone: () => void;
  onCancel: () => void;
}

// The brokerage a saving funds; it applies to every occurrence of the schedule (A278, SB4).
export function BrokerageDialog({
  schedule,
  onDone,
  onCancel,
}: BrokerageDialogProps) {
  const t = useT();
  const overlayOpen = useOverlayOpen();
  const update = useUpdateScheduleMatching();
  const [brokerageID, setBrokerageID] = useState(schedule.brokerage_id ?? null);
  const [error, setError] = useState<string | null>(null);
  const openChange = useStableCallback((open: boolean) => {
    if (!open) onCancel();
  });

  function handleSave() {
    setError(null);
    update
      .mutateAsync({
        id: schedule.id,
        matching: { brokerage_id: brokerageID },
      })
      .then(onDone)
      .catch((caught: unknown) => {
        setError(errorText(caught, t));
      });
  }

  return (
    <Dialog open={overlayOpen} size="md" onOpenChange={openChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("schedule.brokerage.edit")}</DialogTitle>
          <DialogDescription>
            {t("schedule.brokerage.editHint")}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <FormLayout>
            {error !== null && <FormNotice>{error}</FormNotice>}

            <BrokerageField value={brokerageID} onChange={setBrokerageID} />
          </FormLayout>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" tone="secondary" onClick={onCancel}>
            {t("detail.cancel")}
          </Button>
          <Button loading={update.isPending} onClick={handleSave}>
            {t("schedule.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
