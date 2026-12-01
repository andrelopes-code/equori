import type { SheetRow } from "@/features/accounts/balance-sheet/balance-sheet";
import type { RowSettlement } from "@/features/accounts/balance-sheet/use-row-settlement";
import { recordShape } from "@/features/accounts/kind-figures/record-shape";
import { BalanceFacts } from "@/features/accounts/sheet-map/balance-facts";
import { CardFacts } from "@/features/accounts/sheet-map/card-facts";
import { LoanFacts } from "@/features/accounts/sheet-map/loan-facts";
import { ParentFacts } from "@/features/accounts/sheet-map/parent-facts";
import { PropertyFacts } from "@/features/accounts/sheet-map/property-facts";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

export interface MapFactsProps {
  row: SheetRow;
  rows: readonly SheetRow[];
  exception: string | undefined;
  settlement: RowSettlement | undefined;
  institution: string | undefined;
  date: string;
  scale: (code: string) => number;
}

// The second line of a row, by what the account is: a parent's split, a card's limit, a loan's
// payoff, a property's change, else the account of money (spec 2026-12-01-phone-accounts-design,
// PA4 to PA7). A position says nothing more than its quantity.
export function MapFacts({
  row,
  rows,
  exception,
  settlement,
  institution,
  date,
  scale,
}: MapFactsProps) {
  const t = useT();
  const fmt = useMoneyFormat();
  const { account } = row;

  const after = settlement?.after;
  const note =
    exception ??
    (after === undefined
      ? undefined
      : t("account.figure.afterSettlement", {
          amount: fmt.money(after, scale(after.currency)),
        }));
  const shape = recordShape(account);

  if (row.position) return null;

  if (row.hasChildren) return <ParentFacts row={row} rows={rows} />;

  if (account.kind === "credit_card")
    return <CardFacts account={account} scale={scale} />;

  if (shape === "loan") return <LoanFacts account={account} />;

  if (shape === "property")
    return (
      <PropertyFacts account={account} note={note} date={date} scale={scale} />
    );

  return (
    <BalanceFacts
      account={account}
      note={note}
      institution={institution}
      date={date}
      scale={scale}
    />
  );
}
