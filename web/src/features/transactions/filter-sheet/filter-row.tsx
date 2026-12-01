import { Glyph, Icon } from "@slotted/react/icon";

import styles from "@/features/transactions/filter-sheet/filter-sheet.module.css";

interface FilterRowProps {
  label: string;
  value: string;
  set: boolean;
  onOpen: () => void;
}

export function FilterRow({ label, value, set, onOpen }: FilterRowProps) {
  return (
    <button
      type="button"
      className={styles.filterRow}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <span>{label}</span>
      {/* Whitespace keeps the accessible name "label value" where the grid drops it from the layout. */}{" "}
      <span className={styles.filterValue} data-set={set ? "" : undefined}>
        {value}
      </span>
      <span className={styles.rowMark}>
        <Icon size="sm">
          <Glyph name="chevron-right" />
        </Icon>
      </span>
    </button>
  );
}
