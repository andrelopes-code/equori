import { IconButton } from "@slotted/react/button";
import {
  Drawer,
  DrawerBody,
  DrawerHeader,
  DrawerPanel,
  DrawerResizer,
  DrawerTitle,
} from "@slotted/react/drawer";
import { Glyph, Icon } from "@slotted/react/icon";
import { Skeleton, SkeletonRegion } from "@slotted/react/skeleton";
import { TextField } from "@slotted/react/text-field";
import { useState } from "react";

import { FilterNotice } from "@/features/transactions/filter-sheet/filter-notice";
import { FilterOption } from "@/features/transactions/filter-sheet/filter-option";
import { matchGroups } from "@/features/transactions/filter-sheet/filter-options";
import type { OptionGroup } from "@/features/transactions/filter-sheet/filter-options";
import type { MessageKey } from "@/i18n/catalog.en";
import { useT } from "@/i18n/i18n-provider";
import { useOverlayOpen } from "@/ui/dialogs/use-overlay-open";

import styles from "@/features/transactions/filter-sheet/filter-sheet.module.css";

interface FilterListProps {
  title: string;
  searchLabel: string;
  allLabel: string;
  emptyKey: MessageKey;
  failedKey: MessageKey;
  groups: readonly OptionGroup[];
  value: string | null;
  pending: boolean;
  failed: boolean;
  onRetry: () => void;
  onChoose: (value: string | null) => void;
  onBack: () => void;
}

const placeholderRows = [0, 1, 2, 3, 4, 5, 6];

export function FilterList({
  title,
  searchLabel,
  allLabel,
  emptyKey,
  failedKey,
  groups,
  value,
  pending,
  failed,
  onRetry,
  onChoose,
  onBack,
}: FilterListProps) {
  const t = useT();
  const overlayOpen = useOverlayOpen();
  const [query, setQuery] = useState("");

  const shown = matchGroups(groups, query);
  const noMatch = query.trim() !== "" && shown.length === 0;
  const listed = !pending && !failed && !noMatch;

  function handleOpenChange(open: boolean) {
    if (!open) onBack();
  }

  return (
    <Drawer
      open={overlayOpen}
      side="bottom"
      size="full"
      // The search takes no focus on opening: the keyboard opens only when the reader touches it.
      initialFocus="container"
      // A bottom sheet without a footer of its own ends in the drawer's close button, which here
      // closes only the list: it names the way back.
      messages={{ close: t("transactions.filters.back") }}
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

            <span>{title}</span>
          </DrawerTitle>
        </DrawerHeader>

        <DrawerBody>
          <div className={styles.picker}>
            <TextField
              type="search"
              aria-label={searchLabel}
              placeholder={searchLabel}
              start={
                <Icon size="sm">
                  <Glyph name="search" />
                </Icon>
              }
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />

            {pending && (
              <SkeletonRegion>
                {placeholderRows.map((row) => (
                  <div key={row} className={styles.pickOption}>
                    <Skeleton
                      shape="text"
                      inlineSize={row % 2 === 1 ? "40%" : "60%"}
                    />
                  </div>
                ))}
              </SkeletonRegion>
            )}

            <FilterNotice
              pending={pending}
              failed={failed}
              noMatch={noMatch}
              failedKey={failedKey}
              emptyKey={emptyKey}
              query={query}
              onRetry={onRetry}
              onClearSearch={() => {
                setQuery("");
              }}
            />

            {listed && (
              <div
                className={styles.pickList}
                role="radiogroup"
                aria-label={title}
              >
                <FilterOption
                  option={{ value: "", label: allLabel }}
                  chosen={value === null}
                  onChoose={() => {
                    onChoose(null);
                  }}
                />

                {shown.map((group) => (
                  <div key={group.heading ?? "plain"} role="presentation">
                    {group.heading !== null && (
                      <div className={styles.pickGroup} role="presentation">
                        {t(group.heading)}
                      </div>
                    )}

                    {group.options.map((option) => (
                      <FilterOption
                        key={option.value}
                        option={option}
                        chosen={option.value === value}
                        onChoose={() => {
                          onChoose(option.value);
                        }}
                      />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </DrawerBody>
      </DrawerPanel>
    </Drawer>
  );
}
