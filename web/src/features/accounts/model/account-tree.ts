import type { components } from "@/api/schema.gen";

type Account = components["schemas"]["Account"];
type AccountClass = Account["class"];

export interface TreeNode {
  account: Account;
  children: TreeNode[];
}

const classOrder: AccountClass[] = [
  "asset",
  "liability",
  "equity",
  "income",
  "expense",
];

function byName(a: TreeNode, b: TreeNode): number {
  return a.account.name.localeCompare(b.account.name);
}

export function buildAccountTree(
  accounts: Account[],
): { class: AccountClass; roots: TreeNode[] }[] {
  const nodes = new Map<string, TreeNode>(
    accounts.map((account) => [account.id, { account, children: [] }]),
  );
  const rootsByClass = new Map<AccountClass, TreeNode[]>();
  for (const node of nodes.values()) {
    const parent =
      node.account.parent_id === undefined
        ? undefined
        : nodes.get(node.account.parent_id);
    if (parent !== undefined) {
      parent.children.push(node);
      continue;
    }
    const roots = rootsByClass.get(node.account.class) ?? [];
    roots.push(node);
    rootsByClass.set(node.account.class, roots);
  }
  for (const node of nodes.values()) node.children.sort(byName);
  return classOrder.flatMap((accountClass) => {
    const roots = rootsByClass.get(accountClass);
    return roots === undefined
      ? []
      : [{ class: accountClass, roots: roots.sort(byName) }];
  });
}

// The rows of a tree in reading order, each with its depth under the roots.
export function flattenTree(
  nodes: TreeNode[],
  depth = 0,
): { account: Account; depth: number }[] {
  return nodes.flatMap((node) => [
    { account: node.account, depth },
    ...flattenTree(node.children, depth + 1),
  ]);
}

// The account and every account under it: the accounts a balance of the account sums (A76).
export function subtreeIds(
  accounts: readonly Account[],
  id: string,
): Set<string> {
  const out = new Set([id]);
  let grew = true;

  while (grew) {
    grew = false;
    for (const account of accounts) {
      if (account.parent_id === undefined || out.has(account.id)) continue;
      if (!out.has(account.parent_id)) continue;

      out.add(account.id);
      grew = true;
    }
  }

  return out;
}
