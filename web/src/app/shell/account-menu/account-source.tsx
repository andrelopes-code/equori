// From Uiverse.io by mdanarul_9390 - https://uiverse.io/mdanarul_9390/slimy-swan-21
// MIT License, Copyright (c) mdanarul_9390 (Md Anarul Sarder)
import { MenuItem } from "@slotted/react/menu";

import styles from "@/app/shell/account-menu/account-source.module.css";
import { ShellIcon } from "@/app/shell/destinations/shell-icon";
import { useT } from "@/i18n/i18n-provider";
import { cx } from "@/ui/cx";

const sourceURL = "https://github.com/andrelopes-code/equori";

const bubbles = [1, 2, 3, 4, 5, 6, 7];

// build-own-element: the public repository, drawn for equori's identity as the Uiverse button
// over the family's item; the item keeps the menu's focus and keyboard.
export function AccountSource() {
  const t = useT();

  return (
    <MenuItem
      render={({ children, className, ...props }) => (
        <a
          {...props}
          className={cx(className, styles.source)}
          href={sourceURL}
          target="_blank"
          rel="noreferrer"
        >
          {bubbles.map((n) => (
            <span key={n} className={styles.bubble} aria-hidden="true" />
          ))}
          {children}
        </a>
      )}
    >
      <span className={styles.content}>
        <ShellIcon name="github" size={14} weight={2.5} />
        <span className={styles.text}>{t("more.github")}</span>
      </span>
    </MenuItem>
  );
}
