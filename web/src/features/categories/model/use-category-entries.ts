import { useMemo } from "react";

import type { components } from "@/api/schema.gen";
import { categoryEntries } from "@/features/categories/model/category-paths";
import type { CategoryEntry } from "@/features/categories/model/category-paths";
import { useSystemName } from "@/features/categories/model/use-system-name";
import { useAppLocale } from "@/i18n/i18n-provider";

type Account = components["schemas"]["Account"];

// Every category with its path, the system accounts named in the reader's language.
export function useCategoryEntries(
  accounts: readonly Account[] | undefined,
): CategoryEntry[] {
  const systemName = useSystemName();
  const [locale] = useAppLocale();

  return useMemo(
    () => categoryEntries(accounts ?? [], locale, systemName),
    [accounts, locale, systemName],
  );
}
