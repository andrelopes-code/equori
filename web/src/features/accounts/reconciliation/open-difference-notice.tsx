import { AssertionOutcomeAlert } from "@/features/accounts/reconciliation/assertion-outcome-alert";
import { OpenDifferenceAlert } from "@/features/accounts/reconciliation/open-difference-alert";
import { useSettleDifference } from "@/features/accounts/reconciliation/use-settle-difference";

interface OpenDifferenceNoticeProps {
  accountId: string;
  scale: (code: string) => number;
}

// The recorded balance that waits, above every tab of the account but the reconciliation, which
// draws it itself.
export function OpenDifferenceNotice({
  accountId,
  scale,
}: OpenDifferenceNoticeProps) {
  const { open, outcome, remains, pending, settle } = useSettleDifference(
    accountId,
    scale,
  );

  return (
    <>
      {outcome !== null && (
        <AssertionOutcomeAlert outcome={outcome} scale={scale} />
      )}

      {open !== undefined && (
        <OpenDifferenceAlert
          open={open}
          remains={remains}
          pending={pending}
          scale={scale}
          onSettle={settle}
        />
      )}
    </>
  );
}
