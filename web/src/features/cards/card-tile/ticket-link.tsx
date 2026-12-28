import { Icon } from "@slotted/react/icon";
import { Link } from "@slotted/react/link";
import type { ReactNode } from "react";

import type { components } from "@/api/schema.gen";
import styles from "@/features/cards/card-tile/statement-ticket.module.css";
import { useT } from "@/i18n/i18n-provider";
import { routeTo } from "@/ui/navigation/route-to";
import { StepGlyph } from "@/ui/navigation/step-glyph";

type Statement = components["schemas"]["StatementSummary"];

interface TicketLinkProps {
  statement: Statement;
  children: ReactNode;
}

// A text of the ticket that opens its statement; the chevron names the destination. The hit area
// reaches 44 px through a pseudo-element (rule M5).
export function TicketLink({ statement, children }: TicketLinkProps) {
  const t = useT();

  return (
    <Link
      variant="neutral"
      underline="hover"
      className={styles.link}
      render={routeTo({
        to: "/cards/$accountId/statements/$statementId",
        params: {
          accountId: statement.account_id,
          statementId: statement.id,
        },
      })}
    >
      {children}{" "}
      <Icon size="sm" tone="muted" directional label={t("cards.viewStatement")}>
        <StepGlyph direction="next" />
      </Icon>
    </Link>
  );
}
