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
import { List } from "@slotted/react/list";
import type { SyntheticEvent } from "react";

import { useScale } from "@/features/setup";
import { NoteCostsFields } from "@/features/transactions/note-costs/note-costs-fields";
import { NoteCostsOrderLine } from "@/features/transactions/note-costs/note-costs-order-line";
import type { NoteCostsGroup } from "@/features/transactions/note-costs/note-costs-groups";
import { useNoteCosts } from "@/features/transactions/note-costs/use-note-costs";
import { formatDate } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { FormNotice } from "@/ui/form-layout/form-notice";

interface NoteCostsDialogProps {
  group: NoteCostsGroup;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// TC11: the orders of one note and the costs the note states, set in one step.
export function NoteCostsDialog({
  group,
  open,
  onOpenChange,
}: NoteCostsDialogProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const scale = useScale();
  const costs = useNoteCosts(group, () => {
    onOpenChange(false);
  });

  function handleOpenChange(next: boolean) {
    if (!next) costs.reset();
    onOpenChange(next);
  }

  function handleSubmit(event: SyntheticEvent) {
    event.preventDefault();
    void costs.submit();
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} size="sm">
      <DialogContent>
        <form noValidate onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{t("noteCosts.title")}</DialogTitle>

            <DialogDescription>
              {formatDate(group.date, locale)}
            </DialogDescription>
          </DialogHeader>

          <DialogBody>
            <List className="mb-6" aria-label={t("noteCosts.orders")}>
              {group.orders.map((order) => (
                <NoteCostsOrderLine key={order.transactionId} order={order} />
              ))}
            </List>

            {scale !== null && (
              <NoteCostsFields
                group={group}
                costs={costs}
                scale={scale(group.currency)}
              />
            )}

            {costs.summary !== null && <FormNotice>{costs.summary}</FormNotice>}
          </DialogBody>

          <DialogFooter>
            <Button
              variant="ghost"
              tone="secondary"
              onClick={() => {
                handleOpenChange(false);
              }}
            >
              {t("detail.cancel")}
            </Button>

            <Button type="submit" loading={costs.pending}>
              {t("noteCosts.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
