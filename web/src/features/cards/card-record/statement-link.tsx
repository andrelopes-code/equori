import { Link } from "@slotted/react/link";

import type { components } from "@/api/schema.gen";
import { useT } from "@/i18n/i18n-provider";
import { routeTo } from "@/ui/navigation/route-to";

type Statement = components["schemas"]["StatementSummary"];

interface StatementLinkProps {
  statement: Statement;
}

// The way from a figure of the card to the statement it reads.
export function StatementLink({ statement }: StatementLinkProps) {
  const t = useT();

  return (
    <Link
      render={routeTo({
        to: "/cards/$accountId/statements/$statementId",
        params: {
          accountId: statement.account_id,
          statementId: statement.id,
        },
      })}
    >
      {t("cards.viewStatement")}
    </Link>
  );
}
