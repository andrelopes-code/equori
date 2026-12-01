import { Glyph, Icon } from "@slotted/react/icon";

import type { FilterOption as FilterOptionData } from "@/features/transactions/filter-sheet/filter-options";

import styles from "@/features/transactions/filter-sheet/filter-sheet.module.css";

interface FilterOptionProps {
  option: FilterOptionData;
  chosen: boolean;
  onChoose: () => void;
}

export function FilterOption({ option, chosen, onChoose }: FilterOptionProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={chosen}
      className={styles.pickOption}
      onClick={onChoose}
    >
      <span className={styles.pickName}>{option.label}</span>

      {option.context === undefined ? (
        <span />
      ) : (
        <span className={styles.pickContext}>{option.context}</span>
      )}

      {chosen ? (
        <span className={styles.pickCheck}>
          <Icon size="sm">
            <Glyph name="check" />
          </Icon>
        </span>
      ) : (
        <span />
      )}
    </button>
  );
}
