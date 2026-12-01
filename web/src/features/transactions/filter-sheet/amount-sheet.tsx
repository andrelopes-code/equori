import { Button, IconButton } from "@slotted/react/button";
import {
  Drawer,
  DrawerBody,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerResizer,
  DrawerTitle,
} from "@slotted/react/drawer";
import { Field, FieldError, FieldLabel } from "@slotted/react/field";
import { Glyph } from "@slotted/react/icon";
import { useState } from "react";

import { useT } from "@/i18n/i18n-provider";
import { useOverlayOpen } from "@/ui/dialogs/use-overlay-open";
import { MoneyInput } from "@/ui/money/money-input";

import styles from "@/features/transactions/filter-sheet/filter-sheet.module.css";

interface AmountSheetProps {
  min: number | undefined;
  max: number | undefined;
  currency: string;
  scale: number;
  onApply: (min: number | undefined, max: number | undefined) => void;
  onRemove: () => void;
  onBack: () => void;
}

export function AmountSheet({
  min,
  max,
  currency,
  scale,
  onApply,
  onRemove,
  onBack,
}: AmountSheetProps) {
  const t = useT();
  const overlayOpen = useOverlayOpen();
  const [from, setFrom] = useState(min ?? 0);
  const [to, setTo] = useState(max ?? 0);

  // Zero is no bound.
  const invalid = to > 0 && from > to;

  function handleOpenChange(open: boolean) {
    if (!open) onBack();
  }

  function handleApply() {
    onApply(from || undefined, to || undefined);
  }

  return (
    <Drawer
      open={overlayOpen}
      side="bottom"
      size="content"
      onOpenChange={handleOpenChange}
    >
      <DrawerPanel>
        <DrawerResizer />

        <DrawerHeader>
          <DrawerTitle className={styles.titleWithBack}>
            <IconButton
              size="sm"
              variant="ghost"
              tone="secondary"
              aria-label={t("transactions.filters.back")}
              onClick={onBack}
            >
              <Glyph name="chevron-left" />
            </IconButton>

            <span>{t("transactions.filter.amount")}</span>
          </DrawerTitle>
        </DrawerHeader>

        <DrawerBody>
          <div className={styles.amountGrid}>
            <Field necessity="none">
              <FieldLabel>{t("transactions.filters.amountFrom")}</FieldLabel>

              <MoneyInput
                size="field"
                sign="neutral"
                value={from}
                onChange={setFrom}
                currency={currency}
                scale={scale}
              />
            </Field>

            <Field necessity="none" invalid={invalid ? true : undefined}>
              <FieldLabel>{t("transactions.filters.amountTo")}</FieldLabel>

              <MoneyInput
                size="field"
                sign="neutral"
                value={to}
                onChange={setTo}
                currency={currency}
                scale={scale}
                invalid={invalid}
              />

              {invalid && (
                <FieldError>{t("transactions.filters.amountBelow")}</FieldError>
              )}
            </Field>
          </div>
        </DrawerBody>

        <DrawerFooter>
          <Button variant="outline" tone="secondary" onClick={onRemove}>
            {t("transactions.filters.amountRemove")}
          </Button>

          <Button disabled={invalid} onClick={handleApply}>
            {t("transactions.filters.amountApply")}
          </Button>
        </DrawerFooter>
      </DrawerPanel>
    </Drawer>
  );
}
