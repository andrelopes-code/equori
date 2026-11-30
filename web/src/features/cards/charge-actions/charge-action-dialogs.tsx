import { toast } from "@slotted/react/toast";

import type { ChargeAction } from "@/features/cards/charge-actions/charge-actions";
import { DeferDialog } from "@/features/cards/charge-actions/defer-dialog";
import { DisputeDialog } from "@/features/cards/charge-actions/dispute-dialog";
import { PlanDrawer } from "@/features/cards/plans-tab/plan-drawer";
import { RefundDialog } from "@/features/cards/charge-actions/refund-dialog";
import { useT } from "@/i18n/i18n-provider";
import { Presence } from "@/ui/dialogs/presence";

interface ChargeActionDialogsProps {
  statementId: string;
  action: ChargeAction | null;
  scale: (code: string) => number;
  openReference: string | undefined;
  onEnd: () => void;
}

// The dialog of the command chosen on a purchase line: a refund, a dispute, a move to the next
// statement or its plan.
export function ChargeActionDialogs({
  statementId,
  action,
  scale,
  openReference,
  onEnd,
}: ChargeActionDialogsProps) {
  const t = useT();

  return (
    <>
      <Presence value={action?.kind === "refund" ? action : undefined}>
        {(a) => (
          <RefundDialog
            line={a.line}
            scale={scale}
            onCancel={onEnd}
            onDone={() => {
              onEnd();
              toast.show({ tone: "success", title: t("refund.done") });
            }}
          />
        )}
      </Presence>
      <Presence value={action?.kind === "dispute" ? action : undefined}>
        {(a) => (
          <DisputeDialog
            line={a.line}
            open={a.open}
            onCancel={onEnd}
            onDone={() => {
              onEnd();
              toast.show({
                tone: "success",
                title: t(
                  a.open === undefined
                    ? "dispute.openDone"
                    : "dispute.resolveDone",
                ),
              });
            }}
          />
        )}
      </Presence>
      <Presence value={action?.kind === "defer" ? action : undefined}>
        {(a) => (
          <DeferDialog
            statementId={statementId}
            line={a.line}
            onCancel={onEnd}
            onDone={() => {
              onEnd();
              toast.show({ tone: "success", title: t("statement.defer.done") });
            }}
          />
        )}
      </Presence>
      <Presence value={action?.kind === "plan" ? action : undefined}>
        {(a) => (
          <PlanDrawer
            planId={a.planId}
            name={a.line.description}
            openReference={openReference}
            scale={scale}
            onClose={onEnd}
          />
        )}
      </Presence>
    </>
  );
}
