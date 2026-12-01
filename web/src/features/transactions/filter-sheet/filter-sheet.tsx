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
import type {
  TransactionSearch,
  TransactionSearchDraft,
} from "@/features/transactions/model/search";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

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

type Section = "account" | "payee" | "tag";

const sectionIds: readonly Section[] = ["account", "payee", "tag"];

const sections = {
  account: {
    field: "account_id",
    list: "accounts",
    label: "transactions.filters.accountOrCategory",
    any: "transactions.filters.anyAccount",
    all: "transactions.filters.allAccounts",
    searchLabel: "transactions.filters.searchAccounts",
    empty: "transactions.filters.noAccount",
    failed: "transactions.filters.accountsFailed",
  },
  payee: {
    field: "payee_id",
    list: "payees",
    label: "transactions.filter.payee",
    any: "transactions.filters.anyPayee",
    all: "transactions.filters.allPayees",
    searchLabel: "transactions.filters.searchPayees",
    empty: "transactions.filters.noPayee",
    failed: "transactions.filters.payeesFailed",
  },
  tag: {
    field: "tag",
    list: "tags",
    label: "transactions.filter.tag",
    any: "transactions.filters.anyTag",
    all: "transactions.filters.allTags",
    searchLabel: "transactions.filters.searchTags",
    empty: "transactions.filters.noTag",
    failed: "transactions.filters.tagsFailed",
  },
} as const;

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

  const [open, setOpen] = useState<Section | "amount" | null>(null);

  // The amount is the base currency's: the API compares the weights of a transaction.
  const currency = settings.data?.base_currency;
  const scale =
    currency === undefined || scaleOf === null ? undefined : scaleOf(currency);
  const count = activeFilterCount(search);
  const summary = amountSummary(search.amount_min, search.amount_max);
  const money = (amount: number) =>
    fmt.money({ amount, currency: currency ?? "" }, scale ?? 0);
  const listed = open === null || open === "amount" ? null : sections[open];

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
        open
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

      {open !== null && listed !== null && (
        <FilterList
          title={t(listed.label)}
          searchLabel={t(listed.searchLabel)}
          allLabel={t(listed.all)}
          emptyKey={listed.empty}
          failedKey={listed.failed}
          groups={groups[open as Section]}
          value={search[listed.field] ?? null}
          pending={lists[listed.list].pending}
          failed={lists[listed.list].failed}
          onRetry={lists[listed.list].retry}
          onChoose={(value) => {
            handleChoose(listed.field, value);
          }}
          onBack={handleBack}
        />
      )}

      {open === "amount" && currency !== undefined && scale !== undefined && (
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
