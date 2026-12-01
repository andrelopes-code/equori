// From Uiverse.io by mdanarul_9390 - https://uiverse.io/mdanarul_9390/slimy-swan-21
// MIT License, Copyright (c) mdanarul_9390 (Md Anarul Sarder)
import { Icon } from "@slotted/react/icon";
import { MenuItem } from "@slotted/react/menu";

import styles from "@/app/shell/account-menu/account-source.module.css";
import { ShellIcon } from "@/app/shell/destinations/shell-icon";
import { useT } from "@/i18n/i18n-provider";
import { cx } from "@/ui/cx";

const sourceURL = "https://github.com/andrelopes-code/equori";

const bubbles = [1, 2, 3, 4, 5, 6, 7];

// build-own-element: the public repository, drawn for equori's identity with a ring of moving
// bubbles around the family's item; the item keeps the menu's focus, keyboard and highlight.
export function AccountSource() {
  const t = useT();

  return (
    <MenuItem
      tone="accent"
      icon={
        <Icon size="sm">
          <ShellIcon name="github" />
        </Icon>
      }
      description={t("more.githubDescription")}
      render={({ children, className, ...props }) => (
        <a
          {...props}
          className={cx(className, styles.source)}
          href={sourceURL}
          target="_blank"
          rel="noreferrer"
        >
          <span className={styles.ring} aria-hidden="true">
            {bubbles.map((n) => (
              <span key={n} className={styles.bubble} />
            ))}
          </span>
          {children}
        </a>
      )}
    >
      {t("more.github")}
    </MenuItem>
  );
}
