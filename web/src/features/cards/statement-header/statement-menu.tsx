import { IconButton } from "@slotted/react/button";
import { Glyph, Icon } from "@slotted/react/icon";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@slotted/react/menu";
import { useNavigate } from "@tanstack/react-router";

import type { StatementCommands } from "@/features/cards/statement-header/statement-commands";
import type { StatementDialog } from "@/features/cards/statement-header/statement-header";
import { useT } from "@/i18n/i18n-provider";
import { useServed } from "@/ui/navigation/use-served";

export interface StatementMenuProps {
  // Below 600 px the menu takes the labelled commands the row has no room for.
  commands: StatementCommands | undefined;
  // Below 600 px the help is an item of the menu, so the row keeps the title's width.
  help: boolean;
  removable: boolean;
  onDialog: (dialog: StatementDialog) => void;
  onRemoveFacts: () => void;
}

// The statement's other commands, behind the header's ellipsis; nothing to list draws no menu.
export function StatementMenu({
  commands,
  help,
  removable,
  onDialog,
  onRemoveFacts,
}: StatementMenuProps) {
  const t = useT();
  const navigate = useNavigate();
  const served = useServed();

  const helpPage = {
    to: "/help/$page",
    params: { page: "statement" },
  } as const;
  const helped = help && served(helpPage);
  const listed =
    helped ||
    removable ||
    (commands !== undefined && Object.values(commands).some(Boolean));

  if (!listed) return null;

  return (
    <Menu>
      <MenuTrigger
        render={(props) => (
          <IconButton
            {...props}
            variant="ghost"
            tone="secondary"
            aria-label={t("account.more")}
          >
            <Icon>
              <Glyph name="ellipsis" />
            </Icon>
          </IconButton>
        )}
      />
      <MenuContent>
        {commands?.pay === true && (
          <MenuItem
            onSelect={() => {
              onDialog("pay");
            }}
          >
            {t("statement.pay")}
          </MenuItem>
        )}
        {commands?.finance === true && (
          <MenuItem
            onSelect={() => {
              onDialog("finance");
            }}
          >
            {t("statement.finance")}
          </MenuItem>
        )}
        {commands?.reconcile === true && (
          <MenuItem
            onSelect={() => {
              onDialog("reconcile");
            }}
          >
            {t("statement.reconcile")}
          </MenuItem>
        )}
        {commands?.facts === true && (
          <MenuItem
            onSelect={() => {
              onDialog("facts");
            }}
          >
            {t("statement.facts")}
          </MenuItem>
        )}
        {helped && (
          <MenuItem
            onSelect={() => {
              void navigate(helpPage);
            }}
          >
            {t("help.screen")}
          </MenuItem>
        )}
        {removable && (
          <MenuItem tone="danger" onSelect={onRemoveFacts}>
            {t("statement.removeFacts")}
          </MenuItem>
        )}
      </MenuContent>
    </Menu>
  );
}
