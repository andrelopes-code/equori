import type { components } from "@/api/schema.gen";
import type { Group } from "@/features/accounts/balance-sheet/balance-groups";
import type { SheetRow } from "@/features/accounts/balance-sheet/balance-sheet";

type Account = components["schemas"]["Account"];

export interface SplitPart {
  id: string;
  // The part of the parent's sub-accounts, in percent, one decimal.
  share: number;
  // The sub-account's colour slot, which its node on the rail takes too.
  color: number | undefined;
}

// The colour slot of each group by type (spec 2026-12-01-phone-accounts-design, PA2).
export const groupSlot: Record<Group, number> = {
  available: 5,
  reserves: 3,
  property: 2,
  cards: 1,
  loans: 4,
};

// How a parent divides (PA4): each direct sub-account of money in its colour, and what they
// leave of the parent (its positions and its own balance) as one part in the group's colour. A
// position in another currency is a quantity, so it counts only through that remainder. One part
// alone says nothing, so it draws no split.
export function splitShares(
  parent: SheetRow,
  rows: readonly SheetRow[],
): SplitPart[] {
  const total = parent.subtree.amount;

  if (total <= 0) return [];

  const money = rows.filter(
    (r) =>
      r.parentId === parent.account.id && !r.position && r.subtree.amount > 0,
  );
  const rest = total - money.reduce((sum, r) => sum + r.subtree.amount, 0);
  const parts: SplitPart[] = money.map((r) => ({
    id: r.account.id,
    share: tenths((r.subtree.amount * 100) / total),
    color: r.account.color,
  }));

  if (rest > 0)
    parts.push({
      id: `${parent.account.id}:rest`,
      share: tenths((rest * 100) / total),
      color: undefined,
    });

  return parts.length < 2 ? [] : parts;
}

// The share of a card's limit in use, from 0 to 100 (PA5); undefined without a limit.
export function limitUsage(account: Account): number | undefined {
  const limit = account.card?.credit_limit?.amount;
  const available = account.card?.available_limit?.amount;

  if (limit === undefined || available === undefined || limit <= 0)
    return undefined;

  return tenths(
    Math.min(100, Math.max(0, ((limit - available) * 100) / limit)),
  );
}

function tenths(value: number): number {
  return Math.round(value * 10) / 10;
}
