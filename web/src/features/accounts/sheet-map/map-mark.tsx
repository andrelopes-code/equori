import type { CSSProperties } from "react";

import type { components } from "@/api/schema.gen";
import { AccountAvatar } from "@/features/accounts/account-mark/account-avatar";
import styles from "@/features/accounts/sheet-map/sheet-map.module.css";

type Account = components["schemas"]["Account"];

export interface MapMarkProps {
  account: Account;
  child: boolean;
}

// A top-level account's mark, a card as the plastic itself; a sub-account's node on the rail, in
// its colour (spec 2026-12-01-phone-accounts-design, PA3, PA4).
export function MapMark({ account, child }: MapMarkProps) {
  if (child)
    return (
      <span className={styles.mark}>
        <span
          className={styles.node}
          style={
            (account.color === undefined
              ? {}
              : {
                  "--ink": `var(--equori-slot-${String(account.color)})`,
                }) as CSSProperties
          }
        />
      </span>
    );

  return (
    <span className={styles.mark}>
      <AccountAvatar
        account={account}
        plastic={account.kind === "credit_card"}
        step
      />
    </span>
  );
}
