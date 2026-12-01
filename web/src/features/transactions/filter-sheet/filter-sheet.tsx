import { Button } from "@slotted/react/button";
import {
  Drawer,
  DrawerActions,
  DrawerBody,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerResizer,
  DrawerTitle,
} from "@slotted/react/drawer";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "@/api/api-context";
import { settingsQuery, useScale } from "@/features/setup";
import { AmountSheet } from "@/features/transactions/filter-sheet/amount-sheet";
import { amountLabel } from "@/features/transactions/filter-sheet/amount-label";
import { FilterList } from "@/features/transactions/filter-sheet/filter-list";
import {
  activeFilterCount,
  amountSummary,
  withoutFilters,
} from "@/features/transactions/filter-sheet/filter-options";
import type { OptionGroup } from "@/features/transactions/filter-sheet/filter-options";
import { FilterRow } from "@/features/transactions/filter-sheet/filter-row";
import {
  sectionIds,
  sections,
} from "@/features/transactions/filter-sheet/filter-sections";
import type { Section } from "@/features/transactions/filter-sheet/filter-sections";
import type {
  TransactionSearch,
  TransactionSearchDraft,
} from "@/features/transactions/model/search";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";
import { Presence } from "@/ui/dialogs/presence";
import { useOverlayOpen } from "@/ui/dialogs/use-overlay-open";

import styles from "@/features/transactions/filter-sheet/filter-sheet.module.css";

export interface ListState {
  pending: boolean;
  failed: boolean;
  retry: () => void;
}

export interface FilterLists {
  accounts: ListState;
  payees: ListState;
  tags: ListState;
}

interface FilterSheetProps {
  search: TransactionSearch;
  onSearchChange: (next: TransactionSearchDraft) => void;
  groups: Record<Section, readonly OptionGroup[]>;
  lists: FilterLists;
  onClose: () => void;
}

export function FilterSheet({
  search,
  onSearchChange,
  groups,
  lists,
  onClose,
}: FilterSheetProps) {
  const t = useT();
  const fmt = useMoneyFormat();
  const settings = useQuery(settingsQuery(useApi()));
  const scaleOf = useScale();
  const overlayOpen = useOverlayOpen();

  const [open, setOpen] = useState<Section | "amount" | null>(null);

  // The amount is the base currency's: the API compares the weights of a transaction.
  const currency = settings.data?.base_currency;
  const scale =
    currency === undefined || scaleOf === null ? undefined : scaleOf(currency);
  const count = activeFilterCount(search);
  const summary = amountSummary(search.amount_min, search.amount_max);
  const money = (amount: number) =>
    fmt.money({ amount, currency: currency ?? "" }, scale ?? 0);

  function handleClear() {
    onSearchChange(withoutFilters(search));
  }

  function handleChoose(field: string, value: string | null) {
    onSearchChange({ ...search, [field]: value ?? undefined });
    setOpen(null);
  }

  function handleApplyAmount(min: number | undefined, max: number | undefined) {
    onSearchChange({ ...search, amount_min: min, amount_max: max });
    setOpen(null);
  }

  function handleBack() {
    setOpen(null);
  }

  return (
    <>
      <Drawer
        open={overlayOpen}
        side="bottom"
        size="content"
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <DrawerPanel>
          <DrawerResizer />

          <DrawerHeader>
            <DrawerTitle>{t("transactions.filters.title")}</DrawerTitle>

            {count > 0 && (
              <DrawerActions>
                <Button variant="ghost" tone="secondary" onClick={handleClear}>
                  {t("transactions.filters.clear")}
                </Button>
              </DrawerActions>
            )}
          </DrawerHeader>

          <DrawerBody>
            <div className={styles.sheetBody}>
              {sectionIds.map((id) => (
                <FilterRow
                  key={id}
                  label={t(sections[id].label)}
                  value={
                    selectedLabel(groups[id], search[sections[id].field]) ??
                    t(sections[id].any)
                  }
                  set={search[sections[id].field] !== undefined}
                  onOpen={() => {
                    setOpen(id);
                  }}
                />
              ))}

              {scale !== undefined && (
                <FilterRow
                  label={t("transactions.filter.amount")}
                  value={amountLabel(summary, money, t)}
                  set={summary !== null}
                  onOpen={() => {
                    setOpen("amount");
                  }}
                />
              )}
            </div>
          </DrawerBody>

          <DrawerFooter>
            <Button fullWidth onClick={onClose}>
              {t("transactions.filters.show")}
            </Button>
          </DrawerFooter>
        </DrawerPanel>
      </Drawer>

      <Presence value={open === null || open === "amount" ? undefined : open}>
        {(section) => (
          <FilterList
            title={t(sections[section].label)}
            searchLabel={t(sections[section].searchLabel)}
            allLabel={t(sections[section].all)}
            emptyKey={sections[section].empty}
            failedKey={sections[section].failed}
            groups={groups[section]}
            value={search[sections[section].field] ?? null}
            pending={lists[sections[section].list].pending}
            failed={lists[sections[section].list].failed}
            onRetry={lists[sections[section].list].retry}
            onChoose={(value) => {
              handleChoose(sections[section].field, value);
            }}
            onBack={handleBack}
          />
        )}
      </Presence>

      {currency !== undefined && scale !== undefined && (
        <Presence value={open === "amount" ? true : undefined}>
          {() => (
            <AmountSheet
              min={search.amount_min}
              max={search.amount_max}
              currency={currency}
              scale={scale}
              onApply={handleApplyAmount}
              onRemove={() => {
                handleApplyAmount(undefined, undefined);
              }}
              onBack={handleBack}
            />
          )}
        </Presence>
      )}
    </>
  );
}

function selectedLabel(
  groups: readonly OptionGroup[],
  value: string | undefined,
): string | undefined {
  return groups
    .flatMap((group) => group.options)
    .find((option) => option.value === value)?.label;
}
