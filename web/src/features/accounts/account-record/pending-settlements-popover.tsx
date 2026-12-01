import { Button } from "@slotted/react/button";
import {
  Popover,
  PopoverArrow,
  PopoverBody,
  PopoverClose,
  PopoverContent,
  PopoverHeader,
  PopoverLayer,
  PopoverTitle,
  PopoverTrigger,
} from "@slotted/react/popover";
import { Stack } from "@slotted/react/stack";
import { Text } from "@slotted/react/typography";

import { PendingSettlementGroup } from "@/features/accounts/account-record/pending-settlement-group";
import type { PendingGroup } from "@/features/accounts/account-record/pending-settlements";
import { useT } from "@/i18n/i18n-provider";

interface PendingSettlementsPopoverProps {
  groups: PendingGroup[];
  currency: string;
  scale: number;
  // The page held more transactions than it lists (A275 PS5).
  more: boolean;
  // A row of the Accounts list opens the popover from its note, a word of its text (A275 PS6);
  // without it the trigger is the button "A liquidar".
  note?: string;
}

// The settlements of the account after today, one group per date with the balance after it
// (A275 PS4).
// Review on Slotted issue #258: below 480 px with a coarse pointer this popover is a bottom sheet.
// When the release unifies the sheet, compare it at 390 px with a bottom drawer: entrance, exit by
// the scrim and by a pull (#257, #261), a pull from the body (#239) and the footer.
export function PendingSettlementsPopover({
  groups,
  currency,
  scale,
  more,
  note,
}: PendingSettlementsPopoverProps) {
  const t = useT();

  return (
    <Popover align="end" presentation="auto">
      <PopoverTrigger
        render={(props) =>
          note === undefined ? (
            <Button {...props} size="sm" tone="secondary" variant="ghost">
              {t("account.pending.open")}
            </Button>
          ) : (
            <Button {...props} inline tone="secondary" variant="ghost">
              {note}
            </Button>
          )
        }
      />
      <PopoverLayer>
        <PopoverContent>
          <PopoverHeader>
            <PopoverTitle>{t("account.pending.title")}</PopoverTitle>
            <PopoverClose />
          </PopoverHeader>

          <PopoverBody>
            <Stack gap={5}>
              {groups.map((group) => (
                <PendingSettlementGroup
                  key={group.date}
                  group={group}
                  currency={currency}
                  scale={scale}
                />
              ))}
              {more && (
                <Text size="sm" tone="muted">
                  {t("account.pending.more")}
                </Text>
              )}
            </Stack>
          </PopoverBody>
        </PopoverContent>
        <PopoverArrow />
      </PopoverLayer>
    </Popover>
  );
}
