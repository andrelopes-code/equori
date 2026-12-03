import { Button } from "@slotted/react/button";
import { Glyph, Icon } from "@slotted/react/icon";
import { TextField } from "@slotted/react/text-field";
import { useEffect, useMemo, useRef, useState } from "react";

import type { components } from "@/api/schema.gen";
import type { CategoryEntry } from "@/features/categories";
import { FilterSheet } from "@/features/transactions/filter-sheet/filter-sheet";
import type { FilterLists } from "@/features/transactions/filter-sheet/filter-sheet";
import {
  accountGroups,
  activeFilterCount,
  plainGroups,
} from "@/features/transactions/filter-sheet/filter-options";
import type {
  TransactionSearch,
  TransactionSearchDraft,
} from "@/features/transactions/model/search";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { Presence } from "@/ui/dialogs/presence";
import { useDebounced } from "@/ui/runtime/use-debounced";

import styles from "@/features/transactions/filter-sheet/filter-sheet.module.css";

type Account = components["schemas"]["Account"];
type Payee = components["schemas"]["Payee"];

interface PhoneFiltersProps {
  search: TransactionSearch;
  onSearchChange: (next: TransactionSearchDraft) => void;
  accounts: readonly Account[];
  categories: readonly CategoryEntry[];
  payees: readonly Payee[];
  tags: readonly string[];
  lists: FilterLists;
}

// The phone's search, Filters button and sheet of rows (spec 2026-12-01-phone-filters-design).
// FilterBar presentation="sheet" (Slotted #256, 0.1.0-beta.47) draws such a sheet from the bar's
// fields; the move to it waits for a phone field set that matches this one: one "Conta ou
// categoria" field with its groups, and no voided switch or bar count beside the statement context.
export function PhoneFilters({
  search,
  onSearchChange,
  accounts,
  categories,
  payees,
  tags,
  lists,
}: PhoneFiltersProps) {
  const t = useT();
  const [locale] = useAppLocale();

  const [text, setText] = useState(search.q ?? "");
  const [sheetOpen, setSheetOpen] = useState(false);

  const settled = useRef(text);
  const settledText = useDebounced(text, 320);

  useEffect(() => {
    if (settled.current === settledText) return;
    settled.current = settledText;
    const q = settledText.trim();
    onSearchChange({ ...search, q: q === "" ? undefined : q });
  }, [settledText, search, onSearchChange]);

  const count = activeFilterCount(search);
  const groups = useMemo(() => {
    const collator = new Intl.Collator(locale, { sensitivity: "base" });
    return {
      account: accountGroups(accounts, categories, collator),
      payee: plainGroups(
        payees.map((p) => ({ value: p.id, label: p.name })),
        collator,
      ),
      tag: plainGroups(
        tags.map((tag) => ({ value: tag, label: tag })),
        collator,
      ),
    };
  }, [accounts, categories, payees, tags, locale]);

  return (
    <div className={styles.bar}>
      <TextField
        type="search"
        aria-label={t("transactions.search")}
        placeholder={t("transactions.search")}
        start={
          <Icon size="sm">
            <Glyph name="search" />
          </Icon>
        }
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />

      <Button
        variant="outline"
        tone={count > 0 ? "accent" : "secondary"}
        start={
          <Icon size="sm">
            <Glyph name="funnel" />
          </Icon>
        }
        onClick={() => {
          setSheetOpen(true);
        }}
      >
        {count > 0
          ? t("transactions.filters.openCount", { count })
          : t("transactions.filters.open")}
      </Button>

      <Presence value={sheetOpen ? true : undefined}>
        {() => (
          <FilterSheet
            search={search}
            onSearchChange={onSearchChange}
            groups={groups}
            lists={lists}
            onClose={() => {
              setSheetOpen(false);
            }}
          />
        )}
      </Presence>
    </div>
  );
}
