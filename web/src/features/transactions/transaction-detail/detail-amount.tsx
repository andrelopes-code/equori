import { Stack } from "@slotted/react/stack";
import { Text } from "@slotted/react/typography";

import type { components } from "@/api/schema.gen";
import styles from "@/features/transactions/transaction-detail/transaction-detail.module.css";
import { useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";
import { directionOf, useAmountTone } from "@/ui/money/amount-tone";

type Money = components["schemas"]["Money"];

interface DetailAmountProps {
  money: Money;
  scale: (code: string) => number;
  transfer: boolean;
  voided: boolean;
}

// The amount of a transaction alone on its line, signed and toned as its statement row (spec
// 2026-11-21-mobile-transaction-detail, MD3). A voided one is struck and says so under it: the
// header of a phone draws no marks (spec 2026-12-03-phone-page-header-design, PH6).
export function DetailAmount({
  money,
  scale,
  transfer,
  voided,
}: DetailAmountProps) {
  const t = useT();
  const fmt = useMoneyFormat();
  const amountTone = useAmountTone();

  const direction = transfer ? "none" : directionOf(money.amount);

  return (
    <Stack gap={1}>
      <Text
        data-testid="detail-amount"
        size="3xl"
        weight="semibold"
        numeric="tabular"
        tone={voided ? "muted" : amountTone("flow", direction)}
        className={voided ? styles.struck : styles.amount}
      >
        {fmt.signed(money, scale(money.currency))}
      </Text>
      {voided && (
        <Text size="sm" weight="medium" tone="danger">
          {t("transactions.voided")}
        </Text>
      )}
    </Stack>
  );
}
