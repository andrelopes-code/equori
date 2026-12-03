import {
  ResultState,
  ResultStateContent,
  ResultStateTitle,
} from "@slotted/react/result-state";
import { List } from "@slotted/react/list";
import { Skeleton } from "@slotted/react/skeleton";
import { useId } from "react";

import type { components } from "@/api/schema.gen";
import { PlanRow } from "@/features/cards/plans-tab/plan-row";
import type {
  PlanEntry,
  PlanSections,
} from "@/features/cards/plans-tab/plan-sections";
import styles from "@/features/cards/plans-tab/plans-phone.module.css";
import { planStatusWords } from "@/features/cards/plans-tab/plan-words";
import { formatReferenceMonth } from "@/i18n/format";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";

export interface PlansPhoneProps {
  sections: PlanSections;
  loading: boolean;
  name: (id: string) => string;
  scale: (code: string) => number;
  onOpen: (id: string) => void;
}

const placeholders = ["a", "b", "c"];

// A card's installment plans on a phone: the running ones, then the ended (spec
// 2026-12-01-phone-plans-design).
export function PlansPhone({
  sections,
  loading,
  name,
  scale,
  onOpen,
}: PlansPhoneProps) {
  const t = useT();
  const [locale] = useAppLocale();
  const fmt = useMoneyFormat();
  const runningId = useId();
  const endedId = useId();

  const money = (m: components["schemas"]["Money"] | undefined) =>
    m === undefined ? undefined : fmt.money(m, scale(m.currency));
  const endedLine = (e: PlanEntry) =>
    e.plan.status === "active" && e.last !== undefined
      ? t("plans.endedOn", { month: formatReferenceMonth(e.last, locale) })
      : t(planStatusWords[e.plan.status]);

  if (loading)
    return (
      <div className={styles.list} aria-busy="true">
        <ul className={styles.panel}>
          {placeholders.map((key) => (
            <li key={key} className={styles.placeholderRow}>
              <Skeleton />
              <Skeleton />
            </li>
          ))}
        </ul>
      </div>
    );

  if (sections.running.length === 0 && sections.ended.length === 0)
    return (
      <ResultState status="empty" reach="section">
        <ResultStateContent>
          <ResultStateTitle>{t("plans.none")}</ResultStateTitle>
        </ResultStateContent>
      </ResultState>
    );

  return (
    <div className={styles.list}>
      {sections.running.length > 0 && (
        <section className={styles.group} aria-labelledby={runningId}>
          <h3 className={styles.heading} id={runningId}>
            {t("plans.running")}
          </h3>
          <List
            aria-labelledby={runningId}
            variant="framed"
            size="lg"
            className={styles.plans}
          >
            {sections.running.map((e) => (
              <PlanRow
                key={e.id}
                title={name(e.id)}
                amount={money(e.each)}
                line={t("plans.runningLine", {
                  billed: e.billed,
                  count: e.plan.count,
                  amount: money(e.remaining) ?? "",
                })}
                tone={undefined}
                progress={e.progress}
                onOpen={() => {
                  onOpen(e.id);
                }}
              />
            ))}
          </List>
        </section>
      )}

      {sections.ended.length > 0 && (
        <section className={styles.group} aria-labelledby={endedId}>
          <h3 className={styles.heading} id={endedId}>
            {t("plans.endedHeading")}
          </h3>
          <List
            aria-labelledby={endedId}
            variant="framed"
            size="lg"
            className={styles.plans}
          >
            {sections.ended.map((e) => (
              <PlanRow
                key={e.id}
                title={name(e.id)}
                amount={money(e.each)}
                line={endedLine(e)}
                tone={e.plan.status === "anticipated" ? "success" : undefined}
                onOpen={() => {
                  onOpen(e.id);
                }}
              />
            ))}
          </List>
        </section>
      )}
    </div>
  );
}
