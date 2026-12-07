import {
  Collapsible,
  CollapsibleHeader,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@slotted/react/collapsible";
import { Text } from "@slotted/react/typography";
import { useState } from "react";

import type { components } from "@/api/schema.gen";
import { useT } from "@/i18n/i18n-provider";
import type { ListRow } from "@/features/portfolio/contribution-plan/list/list-rows";
import styles from "@/features/portfolio/contribution-plan/list/plan-list.module.css";
import { PlanRow } from "@/features/portfolio/contribution-plan/list/plan-row";

type Plan = components["schemas"]["ContributionPlan"];

interface PlanListFoldProps {
  title: string;
  rows: ListRow[];
  view: Plan;
  base: number;
  openKey: string | undefined;
  onOpen: (row: ListRow) => void;
}

// The rows that receive nothing, folded under their name, their count in words at the line's end.
// They unfold by themselves while the open panel is one of theirs, until the reader folds them.
export function PlanListFold({
  title,
  rows,
  view,
  base,
  openKey,
  onOpen,
}: PlanListFoldProps) {
  const t = useT();

  const [chosen, setChosen] = useState<boolean | undefined>(undefined);

  const holdsOpen = rows.some((row) => row.key === openKey);
  const count = t(
    rows.length === 1
      ? "contributionPlan.list.noneOne"
      : "contributionPlan.list.noneMany",
    { count: rows.length },
  );

  return (
    <Collapsible
      size="sm"
      mount="lazy"
      open={chosen ?? holdsOpen}
      onOpenChange={setChosen}
    >
      <CollapsibleHeader className={styles.head}>
        <CollapsibleTrigger summary={count}>
          <Text size="sm" weight="semibold" tone="muted">
            {title}
          </Text>
        </CollapsibleTrigger>
      </CollapsibleHeader>

      <CollapsiblePanel>
        <ul className={styles.rows} aria-label={title}>
          {rows.map((row) => (
            <PlanRow
              key={row.key}
              row={row}
              view={view}
              base={base}
              open={row.key === openKey}
              onOpen={onOpen}
            />
          ))}
        </ul>
      </CollapsiblePanel>
    </Collapsible>
  );
}
