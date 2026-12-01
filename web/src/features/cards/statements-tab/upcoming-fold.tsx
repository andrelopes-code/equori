import { Glyph, Icon } from "@slotted/react/icon";
import type { LinkOptions } from "@tanstack/react-router";
import { useId, useState } from "react";

import type { Statement } from "@/features/cards/model/statement-groups";
import { StatementRow } from "@/features/cards/statements-tab/statement-row";
import styles from "@/features/cards/statements-tab/statements-phone.module.css";
import { formatMonthTitle, formatReferenceMonth } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";

export interface UpcomingFoldProps {
  // The statements after the open one, oldest first; at least one.
  statements: readonly Statement[];
  money: (m: Statement["open_amount"]) => string;
  to: (s: Statement) => LinkOptions;
}

// The coming statements folded into one row that opens in place (spec
// 2026-12-01-phone-statements-design, PS5). Rendered as items of the surrounding list.
export function UpcomingFold({ statements, money, to }: UpcomingFoldProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const [open, setOpen] = useState(false);
  const id = useId();

  const last = statements.at(-1);
  const total = {
    amount: statements.reduce((sum, s) => sum + s.open_amount.amount, 0),
    currency: statements[0]?.open_amount.currency ?? "",
  };
  const count =
    statements.length === 1
      ? t("card.statements.upcomingOne")
      : t("card.statements.upcomingMany", { count: statements.length });

  if (last === undefined) return null;

  return (
    <>
      <li>
        <button
          type="button"
          className={styles.fold}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <span className={styles.title}>{count}</span>
          <span className={styles.amount}>{money(total)}</span>
          <span className={styles.meta}>
            {t("card.statements.upcomingUntil", {
              month: formatReferenceMonth(last.reference, locale),
            })}
          </span>
          <span className={styles.icon} aria-hidden="true">
            <Icon size="text">
              <Glyph name="chevron-down" />
            </Icon>
          </span>
        </button>
      </li>

      {open &&
        statements.map((s, index) => (
          <li key={s.id} id={index === 0 ? id : undefined}>
            <StatementRow
              title={formatMonthTitle(s.reference, locale)}
              amount={money(s.open_amount)}
              line={undefined}
              to={to(s)}
            />
          </li>
        ))}
    </>
  );
}
