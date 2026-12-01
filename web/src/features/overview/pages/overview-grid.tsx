import {
  DashboardGrid,
  type DashboardGridProps,
  usePersistedDashboardLayout,
} from "@slotted/react/dashboard-grid";
import { Children, cloneElement, isValidElement } from "react";

import type { Placement } from "@/features/overview/overview-block/overview-block";
import {
  stackedLayout,
  withVisibility,
} from "@/features/overview/pages/stacked-layout";
import { useT } from "@/i18n/i18n-provider";
import {
  overviewLayoutKey,
  overviewLayoutStorage,
  subscribeOverviewLayout,
} from "@/theme/overview-layout";

interface OverviewGridProps extends Omit<
  DashboardGridProps,
  "layout" | "onLayoutChange"
> {
  // Below the desk: the widgets stand in the order of the children and only hide and show.
  stacked: boolean;
}

// The overview's grid in the layout kept with the member's appearance (analytics design 5.2).
// The hook reads storage again when the member's appearance rewrites it after mount.
export function OverviewGrid({
  stacked,
  children,
  ...props
}: OverviewGridProps) {
  const t = useT();
  const persisted = usePersistedDashboardLayout({
    key: overviewLayoutKey,
    storage: overviewLayoutStorage,
    subscribe: subscribeOverviewLayout,
  });

  if (!stacked) {
    return (
      <DashboardGrid
        {...props}
        layout={persisted.layout}
        onLayoutChange={persisted.onLayoutChange}
      >
        {children}
      </DashboardGrid>
    );
  }

  // Workaround for Slotted issue #240: the narrow classes read the desk's cells and left the
  // phone's figures in its gaps, so the phone gets a stacked layout of its own.
  const widgets = Children.toArray(children).filter(isValidElement<Placement>);

  return (
    <DashboardGrid
      {...props}
      // Workaround for Slotted issue #241: the grid's sentence names drag, edges, Alt and Shift.
      messages={{
        ...props.messages,
        editStatus: t("overview.block.stackedStatus"),
      }}
      layout={stackedLayout(
        widgets.map((widget) => widget.props),
        persisted.layout,
      )}
      onLayoutChange={(next) => {
        persisted.onLayoutChange(withVisibility(persisted.layout, next));
      }}
    >
      {widgets.map((widget) =>
        cloneElement(widget, { movable: false, resizable: false }),
      )}
    </DashboardGrid>
  );
}
