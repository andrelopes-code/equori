import { Icon } from "@slotted/react/icon";
import { MenuItem } from "@slotted/react/menu";

import { ShellIcon } from "@/app/shell/destinations/shell-icon";
import { useT } from "@/i18n/i18n-provider";

const sourceURL = "https://github.com/andrelopes-code/equori";

// The public repository, set apart from the commands in the accent tone; it opens in a new tab.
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
      render={(props) => (
        <a {...props} href={sourceURL} target="_blank" rel="noreferrer" />
      )}
    >
      {t("more.github")}
    </MenuItem>
  );
}
