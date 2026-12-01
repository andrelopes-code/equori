// The three list filters of the sheet: the search field each sets and the catalog keys of its rows.
export type Section = "account" | "payee" | "tag";

export const sectionIds: readonly Section[] = ["account", "payee", "tag"];

export const sections = {
  account: {
    field: "account_id",
    list: "accounts",
    label: "transactions.filters.accountOrCategory",
    any: "transactions.filters.anyAccount",
    all: "transactions.filters.allAccounts",
    searchLabel: "transactions.filters.searchAccounts",
    empty: "transactions.filters.noAccount",
    failed: "transactions.filters.accountsFailed",
  },
  payee: {
    field: "payee_id",
    list: "payees",
    label: "transactions.filter.payee",
    any: "transactions.filters.anyPayee",
    all: "transactions.filters.allPayees",
    searchLabel: "transactions.filters.searchPayees",
    empty: "transactions.filters.noPayee",
    failed: "transactions.filters.payeesFailed",
  },
  tag: {
    field: "tag",
    list: "tags",
    label: "transactions.filter.tag",
    any: "transactions.filters.anyTag",
    all: "transactions.filters.allTags",
    searchLabel: "transactions.filters.searchTags",
    empty: "transactions.filters.noTag",
    failed: "transactions.filters.tagsFailed",
  },
} as const;
