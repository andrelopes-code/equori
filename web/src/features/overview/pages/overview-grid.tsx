import {
  DashboardGrid,
  type DashboardGridProps,
  usePersistedDashboardLayout,
} from "@slotted/react/dashboard-grid";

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
  const persisted = usePersistedDashboardLayout({
    key: overviewLayoutKey,
    storage: overviewLayoutStorage,
    subscribe: subscribeOverviewLayout,
  });

  return (
    <DashboardGrid
      {...props}
      narrowOrder={stacked ? "children" : "layout"}
      layout={persisted.layout}
      onLayoutChange={persisted.onLayoutChange}
    >
      {children}
    </DashboardGrid>
  );
}
