import { Button } from "@slotted/react/button";
import { useState } from "react";

import { ChangePasswordDialog } from "@/features/setup/security/change-password-dialog";
import { SettingsGroup } from "@/features/setup/settings-layout/settings-group";
import { SettingsRow } from "@/features/setup/settings-layout/settings-row";
import { useT } from "@/i18n/i18n-provider";

export function SecurityPasswordGroup() {
  const t = useT();
  const [open, setOpen] = useState(false);

  const handleOpen = () => {
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
  };

  return (
    <SettingsGroup
      title={t("security.password.title")}
      description={t("security.password.description")}
    >
      <SettingsRow label={t("security.password.row")}>
        <Button variant="outline" onClick={handleOpen}>
          {t("security.password.change")}
        </Button>
      </SettingsRow>
      {open && <ChangePasswordDialog onClose={handleClose} />}
    </SettingsGroup>
  );
}
