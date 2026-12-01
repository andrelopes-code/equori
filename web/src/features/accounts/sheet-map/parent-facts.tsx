import type { SheetRow } from "@/features/accounts/balance-sheet/balance-sheet";
import { MapMeter } from "@/features/accounts/sheet-map/map-meter";
import { splitShares } from "@/features/accounts/sheet-map/sheet-map";
import styles from "@/features/accounts/sheet-map/sheet-map.module.css";
import { useT } from "@/i18n/i18n-provider";

export interface ParentFactsProps {
  row: SheetRow;
  rows: readonly SheetRow[];
}

// A parent's sub-accounts, counted, and the share of each drawn in its colour, the colour of its
// node on the rail below (spec 2026-12-01-phone-accounts-design, PA4).
export function ParentFacts({ row, rows }: ParentFactsProps) {
  const t = useT();

  const children = rows.filter((r) => r.parentId === row.account.id);
  const positions = children.filter((r) => r.position).length;
  const accounts = children.length - positions;
  const words =
    positions > 0
      ? t(
          positions === 1
            ? "balanceSheet.positionsOne"
            : "balanceSheet.positions",
          {
            count: positions,
          },
        )
      : t(
          accounts === 1
            ? "balanceSheet.subAccountsOne"
            : "balanceSheet.subAccounts",
          {
            count: accounts,
          },
        );
  const parts = splitShares(row, rows).map((part) => ({
    key: part.id,
    share: part.share,
    color: part.color,
  }));

  return (
    <>
      <span className={styles.detail}>{words}</span>
      {parts.length > 0 && <MapMeter parts={parts} />}
    </>
  );
}
