import { useField } from "@slotted/react/field";
import { Glyph, Icon } from "@slotted/react/icon";
import { useEffect, useId, useState } from "react";

import type { components } from "@/api/schema.gen";
import { AccountMark } from "@/features/accounts";
import styles from "@/features/transactions/account-field/account-field.module.css";
import { AccountDetail } from "@/features/transactions/account-field/account-detail";
import { operationOf } from "@/features/transactions/account-field/account-operation";
import {
  groupAccounts,
  pickable,
} from "@/features/transactions/model/account-groups";
import { AccountSheet } from "@/features/transactions/account-field/account-sheet";
import { ConsequenceSentence } from "@/features/transactions/account-field/consequence-sentence";
import { useAccountChoices } from "@/features/transactions/account-field/use-account-choices";
import type { MessageKey } from "@/i18n/catalog.en";
import { useAppLocale, useT } from "@/i18n/i18n-provider";
import { useMoneyFormat } from "@/privacy/use-money-format";
import { Presence } from "@/ui/dialogs/presence";

type Account = components["schemas"]["Account"];

// The account an entry moves money through. Each option says what choosing it does with the
// amount. A field opens them in a sheet at every width: a list of every account inline grows
// the form by its length.
export function AccountField({
  accounts,
  value,
  onChange,
  exclude,
  title,
  amount,
  direction,
  date,
  categoryId,
  payeeId,
  kind,
  currency,
  scale,
  compact = false,
  context: contextText,
}: {
  accounts: readonly Account[];
  value: string | null;
  onChange: (id: string) => void;
  exclude: string | null;
  // The radio group's name; two account fields on one form need two.
  name: string;
  // The field's label, which titles the sheet.
  title: string;
  amount: number;
  direction: "out" | "in";
  date: string;
  categoryId: string | null;
  payeeId: string | null;
  kind: "expense" | "income" | "transfer";
  // The amount's currency: the chosen account's, or the base currency before one is chosen.
  currency: string;
  scale: (currency: string) => number;
  // A field that names an account before any amount is known, such as the capture's default
  // account, states no consequence.
  compact?: boolean;
  // The sheet's description, in place of the one the amount and kind compose.
  context?: string;
}) {
  const t = useT();
  const [locale] = useAppLocale();
  const fmt = useMoneyFormat();
  const field = useField();
  const register = field?.registerControl;
  useEffect(() => {
    register?.();
  }, [register]);
  const sentenceId = useId();
  const triggerId = useId();
  const [open, setOpen] = useState(false);

  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  const offered = groupAccounts(
    pickable(accounts, value, exclude),
    collator,
  ).flatMap((g) => g.accounts);
  const operation = operationOf(kind, direction);
  const {
    choices: computed,
    suggestion,
    loading,
  } = useAccountChoices({
    accounts: offered,
    all: accounts,
    amount,
    operation,
    currency,
    date,
    categoryId,
    payeeId,
  });
  // Without an amount an option has no consequence to state and no reason to be unavailable.
  const choices = compact
    ? computed.map((c) => ({ ...c, consequence: null, unavailable: null }))
    : computed;
  const chosen = choices.find((c) => c.account.id === value);
  const describedBy = [compact ? undefined : sentenceId, field?.describedBy]
    .filter((id) => id !== undefined && id !== "")
    .join(" ");

  const sentence = compact ? null : (
    <ConsequenceSentence
      id={sentenceId}
      account={chosen?.account}
      consequence={chosen?.consequence ?? null}
      scale={chosen === undefined ? 0 : scale(chosen.account.currency)}
    />
  );

  const category = accounts.find((a) => a.id === categoryId)?.name;
  const figure = fmt.money({ amount, currency }, scale(currency));
  const context =
    contextText ??
    (kind === "transfer"
      ? t("accountChoice.context.transfer", { amount: figure })
      : category === undefined
        ? t(`accountChoice.context.${kind}`, { amount: figure })
        : t(`accountChoice.context.${kind}In` as MessageKey, {
            amount: figure,
            category,
          }));

  return (
    <div className={styles.field}>
      <button
        type="button"
        id={field?.ids.control}
        aria-labelledby={
          field === undefined ? undefined : `${field.ids.label} ${triggerId}`
        }
        className={styles.trigger}
        aria-haspopup="dialog"
        aria-describedby={describedBy}
        aria-invalid={field?.invalid === true ? true : undefined}
        onClick={() => {
          setOpen(true);
        }}
      >
        {chosen === undefined ? (
          <span id={triggerId} className={styles.placeholder}>
            {t("accountChoice.choose")}
          </span>
        ) : (
          <>
            <AccountMark
              shape={chosen.shape}
              name={chosen.institution ?? chosen.account.name}
              color={chosen.account.color}
              logo={chosen.logo}
              progress={chosen.progress}
              size="sm"
            />
            <span id={triggerId} className={styles.text}>
              <span className={styles.name}>{chosen.account.name}</span>
              <span className={styles.detail}>
                <AccountDetail
                  choice={chosen}
                  scale={scale(chosen.account.currency)}
                />
              </span>
            </span>
          </>
        )}
        <span className={styles.change} aria-hidden="true">
          {chosen === undefined ? (
            <Icon size="sm">
              <Glyph name="chevron-right" />
            </Icon>
          ) : (
            t("accountChoice.change")
          )}
        </span>
      </button>
      {sentence}
      <Presence value={open ? true : undefined}>
        {() => (
          <AccountSheet
            title={title}
            context={context}
            choices={choices}
            value={value}
            operation={operation}
            compact={compact}
            collator={collator}
            loading={loading}
            suggestion={suggestion}
            scale={scale}
            onPick={(id) => {
              onChange(id);
              setOpen(false);
            }}
            onClose={() => {
              setOpen(false);
            }}
          />
        )}
      </Presence>
    </div>
  );
}
