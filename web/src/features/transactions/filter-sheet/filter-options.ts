import type { components } from "@/api/schema.gen";
import type { CategoryEntry } from "@/features/categories";
import type {
  TransactionSearch,
  TransactionSearchDraft,
} from "@/features/transactions/model/search";
import type { MessageKey } from "@/i18n/catalog.en";

type Account = components["schemas"]["Account"];

export interface FilterOption {
  value: string;
  label: string;
  context?: string;
}

export interface OptionGroup {
  heading: MessageKey | null;
  options: FilterOption[];
}

export type AmountSummary =
  | { kind: "equal"; amount: number }
  | { kind: "between"; min: number; max: number }
  | { kind: "atLeast"; min: number }
  | { kind: "atMost"; max: number }
  | null;

const accountKinds = ["checking", "savings", "cash", "benefit", "reserve"];

export function accountGroups(
  accounts: readonly Account[],
  categories: readonly CategoryEntry[],
  collator: Intl.Collator,
): OptionGroup[] {
  const balance = accounts.filter(
    (a) =>
      (a.class === "asset" || a.class === "liability") &&
      a.closed_on === undefined &&
      a.system_role === undefined,
  );
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const categoryOptions = categories
    .filter((c) => !c.archived && !c.uncategorized)
    .map((c): FilterOption => {
      const parent =
        c.parentId === undefined ? undefined : names.get(c.parentId);
      return parent === undefined
        ? { value: c.id, label: c.name }
        : { value: c.id, label: c.name, context: parent };
    });

  return sortedGroups(
    [
      ["transactions.filters.group.accounts", ofKind(balance, accountKinds)],
      ["transactions.filters.group.cards", ofKind(balance, ["credit_card"])],
      [
        "transactions.filters.group.investments",
        ofKind(balance, ["brokerage"]),
      ],
      ["transactions.filters.group.other", otherKinds(balance)],
      ["transactions.filters.group.categories", categoryOptions],
    ],
    collator,
  );
}

export function plainGroups(
  options: readonly FilterOption[],
  collator: Intl.Collator,
): OptionGroup[] {
  return sortedGroups([[null, [...options]]], collator);
}

export function matchGroups(
  groups: readonly OptionGroup[],
  query: string,
): OptionGroup[] {
  const needle = fold(query.trim());
  if (needle === "") return [...groups];

  return groups
    .map((group) => ({
      heading: group.heading,
      options: group.options.filter((o) =>
        fold(`${o.label} ${o.context ?? ""}`).includes(needle),
      ),
    }))
    .filter((group) => group.options.length > 0);
}

export function activeFilterCount(search: TransactionSearch): number {
  const amount =
    search.amount_min !== undefined || search.amount_max !== undefined;

  return (
    [search.account_id, search.payee_id, search.tag].filter(
      (v) => v !== undefined,
    ).length + (amount ? 1 : 0)
  );
}

export function withoutFilters(
  search: TransactionSearch,
): TransactionSearchDraft {
  return {
    ...search,
    account_id: undefined,
    payee_id: undefined,
    tag: undefined,
    amount_min: undefined,
    amount_max: undefined,
  };
}

export function amountSummary(
  min: number | undefined,
  max: number | undefined,
): AmountSummary {
  if (min !== undefined && max !== undefined) {
    return min === max
      ? { kind: "equal", amount: min }
      : { kind: "between", min, max };
  }
  if (min !== undefined) return { kind: "atLeast", min };
  if (max !== undefined) return { kind: "atMost", max };

  return null;
}

function sortedGroups(
  groups: readonly (readonly [MessageKey | null, FilterOption[]])[],
  collator: Intl.Collator,
): OptionGroup[] {
  return groups
    .filter(([, options]) => options.length > 0)
    .map(([heading, options]) => ({
      heading,
      options: [...options].sort((a, b) => collator.compare(a.label, b.label)),
    }));
}

function ofKind(accounts: readonly Account[], kinds: string[]): FilterOption[] {
  return accounts
    .filter((a) => a.kind !== undefined && kinds.includes(a.kind))
    .map((a) => ({ value: a.id, label: a.name }));
}

function otherKinds(accounts: readonly Account[]): FilterOption[] {
  const named = [...accountKinds, "credit_card", "brokerage"];

  return accounts
    .filter((a) => a.kind === undefined || !named.includes(a.kind))
    .map((a) => ({ value: a.id, label: a.name }));
}

function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
