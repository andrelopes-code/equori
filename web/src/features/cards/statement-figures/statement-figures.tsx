import { Stack } from "@slotted/react/stack";

import type { components } from "@/api/schema.gen";
import { DifferenceProposal } from "@/features/cards/statement-figures/difference-proposal";
import { StatementReceipt } from "@/features/cards/statement-figures/statement-receipt";
import { StatementSummary } from "@/features/cards/statement-figures/statement-summary";
import { UnconfirmedNotice } from "@/features/cards/statement-figures/unconfirmed-notice";

type Statement = components["schemas"]["StatementDetail"];

interface StatementFiguresProps {
  statement: Statement;
  scale: (code: string) => number;
}

// The statement's terms (spec 2026-12-01-phone-statement-detail-design): its figures as peers,
// how its total adds up, and the notices that ask for a decision.
export function StatementFigures({ statement, scale }: StatementFiguresProps) {
  return (
    <Stack gap={4}>
      <StatementSummary statement={statement} scale={scale} />
      <StatementReceipt statement={statement} scale={scale} />
      <DifferenceProposal statement={statement} scale={scale} />
      <UnconfirmedNotice statement={statement} />
    </Stack>
  );
}
