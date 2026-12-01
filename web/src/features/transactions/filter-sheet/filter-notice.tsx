import { Button } from "@slotted/react/button";
import { Text } from "@slotted/react/typography";

import type { MessageKey } from "@/i18n/catalog.en";
import { useT } from "@/i18n/i18n-provider";

import styles from "@/features/transactions/filter-sheet/filter-sheet.module.css";

interface FilterNoticeProps {
  pending: boolean;
  failed: boolean;
  noMatch: boolean;
  failedKey: MessageKey;
  emptyKey: MessageKey;
  query: string;
  onRetry: () => void;
  onClearSearch: () => void;
}

export function FilterNotice({
  pending,
  failed,
  noMatch,
  failedKey,
  emptyKey,
  query,
  onRetry,
  onClearSearch,
}: FilterNoticeProps) {
  const t = useT();

  if (pending) return null;

  if (failed) {
    return (
      <div className={styles.notice}>
        <Text>{t(failedKey)}</Text>

        <Button variant="outline" tone="secondary" onClick={onRetry}>
          {t("transactions.filters.retry")}
        </Button>
      </div>
    );
  }

  if (noMatch) {
    return (
      <div className={styles.notice}>
        <Text>{t(emptyKey, { query: query.trim() })}</Text>

        <Button variant="outline" tone="secondary" onClick={onClearSearch}>
          {t("transactions.filters.clearSearch")}
        </Button>
      </div>
    );
  }

  return null;
}
