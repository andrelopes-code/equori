import { Skeleton } from "@slotted/react/skeleton";

import styles from "@/features/cards/statements-tab/statements-phone.module.css";

const rows = ["a", "b", "c", "d"];

// The statements while they load: rows of a month and a line, at the height of a statement row.
export function StatementsPlaceholder() {
  return (
    <div className={styles.list} aria-busy="true">
      <ul className={styles.panel}>
        {rows.map((key) => (
          <li key={key} className={styles.placeholderRow}>
            <Skeleton />
            <Skeleton />
          </li>
        ))}
      </ul>
    </div>
  );
}
