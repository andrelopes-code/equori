import type { components } from "@/api/schema.gen";
import { planProgress } from "@/features/cards/plans-tab/card-plans";

type InstallmentPlan = components["schemas"]["InstallmentPlan"];
type Money = components["schemas"]["Money"];

export interface PlanEntry {
  id: string;
  plan: InstallmentPlan;
  billed: number;
  each: Money | undefined;
  remaining: Money | undefined;
  last: string | undefined;
  // Installments billed against the count, in percent, one decimal.
  progress: number;
}

export interface PlanSections {
  running: PlanEntry[];
  ended: PlanEntry[];
}

// The plans of a card as the phone reads them: the running ones, the one that ends first on top,
// then the anticipated, cancelled and fully billed ones (spec 2026-12-01-phone-plans-design).
export function planSections(
  ids: readonly string[],
  plans: readonly (InstallmentPlan | undefined)[],
  openReference: string,
): PlanSections {
  const entries = ids.flatMap((id, index) => {
    const plan = plans[index];

    return plan === undefined ? [] : [entryOf(id, plan, openReference)];
  });
  const running = entries
    .filter(isRunning)
    .sort((a, b) => (a.last ?? "").localeCompare(b.last ?? ""));

  return { running, ended: entries.filter((e) => !isRunning(e)) };
}

function entryOf(
  id: string,
  plan: InstallmentPlan,
  openReference: string,
): PlanEntry {
  const progress = planProgress(plan, openReference);

  return {
    id,
    plan,
    ...progress,
    progress:
      plan.count === 0
        ? 0
        : Math.round((progress.billed * 1000) / plan.count) / 10,
  };
}

function isRunning(e: PlanEntry): boolean {
  return e.plan.status === "active" && (e.remaining?.amount ?? 0) > 0;
}
