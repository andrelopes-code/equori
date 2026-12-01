import { Glyph, Icon } from "@slotted/react/icon";

import type { SheetLine } from "@/features/accounts/balance-sheet/sheet-lines";
import styles from "@/features/accounts/sheet-map/sheet-map.module.css";
import { useT } from "@/i18n/i18n-provider";

type PositionsLine = Extract<SheetLine, { type: "positions" }>;

export interface MapPositionsProps {
  line: PositionsLine;
  parentName: string;
  onToggle: (parentId: string) => void;
}

// The positions of a parent folded into one node of its rail, which opens them in place (AL12).
export function MapPositions({
  line,
  parentName,
  onToggle,
}: MapPositionsProps) {
  const t = useT();

  return (
    <li className={styles.item} data-child="">
      <button
        type="button"
        className={styles.row}
        data-child=""
        data-last={(line.last && !line.open) || undefined}
        aria-expanded={line.open}
        aria-label={t(
          line.open
            ? "balanceSheet.collapsePositions"
            : "balanceSheet.expandPositions",
          { name: parentName },
        )}
        onClick={() => {
          onToggle(line.parentId);
        }}
      >
        <span className={styles.mark}>
          <span className={styles.node} />
        </span>
        <span className={styles.name}>
          {t(
            line.count === 1
              ? "balanceSheet.positionsOne"
              : "balanceSheet.positions",
            {
              count: line.count,
            },
          )}
        </span>
        <span className={styles.chevron} aria-hidden="true">
          <Icon size="text">
            <Glyph name="chevron-down" />
          </Icon>
        </span>
      </button>
    </li>
  );
}
