import { useId } from "react";

import { institutionNote } from "@/features/accounts/balance-sheet/institution-note";
import type { SheetGroupProps } from "@/features/accounts/balance-sheet/sheet-group-props";
import { sheetLines } from "@/features/accounts/balance-sheet/sheet-lines";
import { MapHead } from "@/features/accounts/sheet-map/map-head";
import { MapPositions } from "@/features/accounts/sheet-map/map-positions";
import { MapRow } from "@/features/accounts/sheet-map/map-row";
import styles from "@/features/accounts/sheet-map/sheet-map.module.css";
import { useT } from "@/i18n/i18n-provider";

// A group of the balance sheet below the wide page: its head in the group's colour, then one
// panel of rows that share their columns (spec 2026-12-01-phone-accounts-design). A parent stays
// open; only the positions fold (AL12).
export function MapGroup({
  section,
  label,
  view,
  institutions,
  showInstitution,
  date,
  scale,
  onTogglePositions,
}: SheetGroupProps) {
  const t = useT();
  const headId = useId();

  const lines = sheetLines(section.rows, {
    closed: new Set(),
    positionsOpen: view.positionsOpen,
  });
  const names = new Map(
    section.rows.map((row) => [row.account.id, row.account.name]),
  );

  return (
    <section
      className={styles.group}
      data-group={section.group}
      aria-labelledby={headId}
    >
      <MapHead
        id={headId}
        label={label}
        total={section.total}
        scale={scale(section.total.currency)}
        share={section.share}
      />

      <ul className={styles.panel} aria-label={label}>
        {lines.map((line) =>
          line.type === "positions" ? (
            <MapPositions
              key={`${line.parentId}:positions`}
              line={line}
              parentName={names.get(line.parentId) ?? ""}
              onToggle={onTogglePositions}
            />
          ) : (
            <MapRow
              key={line.row.account.id}
              line={line}
              rows={section.rows}
              institution={
                showInstitution && line.row.depth === 0
                  ? institutionNote(line.row.account, institutions)
                  : undefined
              }
              date={date}
              scale={scale}
            />
          ),
        )}
      </ul>

      {section.excluded > 0 && (
        <p className={styles.note}>
          {section.excluded === 1
            ? t("balanceSheet.excludedOne")
            : t("balanceSheet.excluded", { count: section.excluded })}
        </p>
      )}
    </section>
  );
}
