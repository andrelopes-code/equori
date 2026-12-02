import { IconButton } from "@slotted/react/button";
import { Glyph, Icon } from "@slotted/react/icon";

import { AssistantIcon } from "@/features/assistant/panel/assistant-icon";
import styles from "@/features/assistant/panel/assistant-panel.module.css";
import { useT } from "@/i18n/i18n-provider";

interface HeaderActionsProps {
  listing: boolean;
  phone: boolean;
  onBack: () => void;
  onHistory: () => void;
  onNew: () => void;
  onClose: () => void;
}

// The pane's and the sheet's header actions; the close is the group's last button. A phone's sheet
// closes by a drag down, the scrim or the back gesture, so it draws no close.
export function HeaderActions({
  listing,
  phone,
  onBack,
  onHistory,
  onNew,
  onClose,
}: HeaderActionsProps) {
  const t = useT();

  // DrawerActions draws its buttons at the close's 24 px box so they align with the close. The
  // phone's sheet draws no close, so its buttons state the large step of the top app bar.
  const size = phone ? "lg" : undefined;

  return (
    <div className={styles.headerActions}>
      {listing ? (
        <IconButton
          aria-label={t("assistant.back")}
          size={size}
          onClick={onBack}
        >
          <Icon directional>
            <Glyph name="arrow-left" />
          </Icon>
        </IconButton>
      ) : (
        <IconButton
          aria-label={t("assistant.history")}
          size={size}
          onClick={onHistory}
        >
          <Icon>
            <AssistantIcon name="history" />
          </Icon>
        </IconButton>
      )}
      <IconButton
        aria-label={t("assistant.new_conversation")}
        size={size}
        onClick={onNew}
      >
        <Icon>
          <AssistantIcon name="new" />
        </Icon>
      </IconButton>
      {!phone && (
        <IconButton aria-label={t("detail.close")} onClick={onClose}>
          <Icon>
            <Glyph name="x" />
          </Icon>
        </IconButton>
      )}
    </div>
  );
}
