import type { DashboardLayout } from "@slotted/react/dashboard-grid";

export interface StackedWidget {
  value: string;
  defaultColumns: number;
  defaultRows: number;
}

// The phone's layout: each widget under the one before it, in the page's order, so the grid's
// narrow classes read that order. Only the hidden state comes from the stored layout, which holds
// the desk's cells.
export function stackedLayout(
  widgets: readonly StackedWidget[],
  stored: DashboardLayout,
): DashboardLayout {
  const hidden = new Set(
    stored.filter((item) => item.hidden === true).map((item) => item.key),
  );
  let y = 0;

  return widgets.map((widget) => {
    const item = {
      key: widget.value,
      x: 0,
      y,
      w: widget.defaultColumns,
      h: widget.defaultRows,
    };
    if (hidden.has(widget.value)) return { ...item, hidden: true };

    y += widget.defaultRows;

    return item;
  });
}

// The stored layout with the hidden state of a stacked one: the desk's cells stay as they are, and
// a widget the desk does not hold is stored only while it is hidden.
export function withVisibility(
  stored: DashboardLayout,
  next: DashboardLayout,
): DashboardLayout {
  const hidden = new Map(next.map((item) => [item.key, item.hidden === true]));
  const kept = stored.map((item) => {
    const cell = { key: item.key, x: item.x, y: item.y, w: item.w, h: item.h };

    return (hidden.get(item.key) ?? item.hidden === true)
      ? { ...cell, hidden: true }
      : cell;
  });
  const keys = new Set(stored.map((item) => item.key));
  const added = next.filter(
    (item) => !keys.has(item.key) && item.hidden === true,
  );

  return [...kept, ...added];
}
