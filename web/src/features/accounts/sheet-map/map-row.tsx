import { Link } from "@slotted/react/link";

import type { SheetRow } from "@/features/accounts/balance-sheet/balance-sheet";
import type { SheetLine } from "@/features/accounts/balance-sheet/sheet-lines";
import { useRowSettlement } from "@/features/accounts/balance-sheet/use-row-settlement";
import { accountRoute } from "@/features/accounts/model/account-route";
import { MapFacts } from "@/features/accounts/sheet-map/map-facts";
import { MapMark } from "@/features/accounts/sheet-map/map-mark";
import styles from "@/features/accounts/sheet-map/sheet-map.module.css";
import { useRowException } from "@/features/accounts/sheet-map/use-row-exception";
import { MoneyFigure } from "@/ui/money/money-figure";
import { routeTo } from "@/ui/navigation/route-to";

type AccountLine = Extract<SheetLine, { type: "account" }>;

export interface MapRowProps {
  line: AccountLine;
  rows: readonly SheetRow[];
  institution: string | undefined;
  date: string;
  scale: (code: string) => number;
}

// One account of the map: its mark, its name and its amount, then what it is (spec
// 2026-12-01-phone-accounts-design, PA3 to PA7). The row opens the account.
export function MapRow({ line, rows, institution, date, scale }: MapRowProps) {
  const { row } = line;
  const { account } = row;
  const child = row.depth > 0;
  const parent = row.hasChildren;
  const settlement = useRowSettlement(account, date, parent);
  const exception = useRowException(account, !parent && !row.position, scale);

  const amount = settlement?.settled ?? (parent ? row.subtree : row.balance);
  const over = (account.card?.available_limit?.amount ?? 0) < 0;
  const tone = rowTone(over, exception);

  return (
    <li className={styles.item} data-child={child || undefined}>
      <Link
        variant="neutral"
        underline="none"
        className={styles.row}
        data-child={child || undefined}
        data-last={(child && line.last) || undefined}
        data-parent={parent || undefined}
        data-tone={tone}
        render={routeTo(accountRoute(account))}
      >
        <MapMark account={account} child={child} />
        <span className={styles.name}>{account.name}</span>
        <span className={styles.amount}>
          <MoneyFigure
            amount={amount.amount}
            currency={amount.currency}
            scale={scale(amount.currency)}
          />
        </span>
        <MapFacts
          row={row}
          rows={rows}
          exception={exception}
          settlement={settlement}
          institution={institution}
          date={date}
          scale={scale}
        />
      </Link>
    </li>
  );
}

function rowTone(
  over: boolean,
  exception: string | undefined,
): "danger" | "warning" | undefined {
  if (over) return "danger";

  return exception === undefined ? undefined : "warning";
}
