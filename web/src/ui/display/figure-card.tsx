import {
  StatCard,
  StatCardAction,
  StatCardComparison,
  StatCardDelta,
  StatCardFigure,
  StatCardHeader,
  StatCardLabel,
  StatCardMessage,
  StatCardTrend,
  StatCardValue,
} from "@slotted/react/stat-card";
import { use } from "react";
import type { ReactNode } from "react";

import { FigureRow } from "@/ui/display/figure-row";
import { FigureRowsContext } from "@/ui/display/figure-rows-context";
import { MoneyValue } from "@/ui/money/money-value";
import type { MoneyAmount } from "@/ui/money/money-value";

export interface FigureCardProps {
  label: string;
  // Text as written, or an amount drawn with its symbol apart; undefined draws the family's empty state.
  value: string | MoneyAmount | undefined;
  note: ReactNode;
  action?: ReactNode;
  // A fraction: 0.124 reads "+12.4%".
  delta?: number | undefined;
  // A Sparkline of the figure's recent values.
  trend?: ReactNode;
  // "none" for a figure with no good direction.
  goodWhen?: "up" | "down" | "none";
  // A figure past a threshold the page states. The note says which one: colour is never the only
  // channel (OV-04).
  attention?: "warning" | "danger" | undefined;
  loading?: boolean;
}

// One figure of a page: a label, a value, the line that says what it counts, and optionally the
// change from the month before, a trend, and a door to the records. Inside the phone panel of a
// FigureGrid it is a row (spec 2026-12-01-phone-figures-design, PF1).
export function FigureCard(props: FigureCardProps) {
  const asRow = use(FigureRowsContext);

  if (asRow) return <FigureRow {...props} />;

  const {
    label,
    value,
    note,
    action,
    delta,
    trend,
    goodWhen = "up",
    attention,
    loading = false,
  } = props;
  const empty = !loading && value === undefined;

  return (
    <StatCard
      size="sm"
      layout="stacked"
      loading={loading}
      status={empty ? "empty" : "ready"}
      goodWhen={goodWhen}
      formatOptions={{ maximumFractionDigits: 1 }}
      {...(attention === undefined ? {} : { attention })}
      {...(delta === undefined ? {} : { delta })}
    >
      <StatCardHeader>
        <StatCardLabel>{label}</StatCardLabel>
        {action !== undefined && <StatCardAction>{action}</StatCardAction>}
      </StatCardHeader>
      <StatCardFigure>
        {typeof value === "object" ? (
          <MoneyValue {...value} />
        ) : (
          <StatCardValue value={value} />
        )}
        {delta !== undefined && <StatCardDelta />}
      </StatCardFigure>
      {trend !== undefined && <StatCardTrend>{trend}</StatCardTrend>}
      {/* Review on Slotted issue #274: StatCardGroup's panel reads the comparison inside
          StatCardFigure; it moves there with the panel. */}
      {/* A card with no value draws its note as the message only: the family keeps a comparison
          of an empty card in the page, hidden, and the words would stand twice. */}
      {empty ? (
        <StatCardMessage>{note}</StatCardMessage>
      ) : (
        <StatCardComparison>{note}</StatCardComparison>
      )}
    </StatCard>
  );
}
