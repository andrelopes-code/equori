import { usePageSizeClass } from "@slotted/react/page";
import type { ReactNode } from "react";

import styles from "@/ui/display/figure-grid.module.css";
import rows from "@/ui/display/figure-rows.module.css";
import { FigureRowsContext } from "@/ui/display/figure-rows-context";

export interface FigureGridProps {
  label: string;
  children: ReactNode;
}

// RP-02, OV-05: the figures of a page are peer tiles in one grid, as many per line as fit. In the
// compact size class they are one panel of rows under a lead figure (OV-02; spec
// 2026-12-01-phone-figures-design, PF1). RP-02's two columns on a phone contradict OV-02 (Slotted
// issue #246).
export function FigureGrid({ label, children }: FigureGridProps) {
  const compact = usePageSizeClass() === "compact";

  return (
    <FigureRowsContext value={compact}>
      <section
        aria-label={label}
        className={compact ? rows.panel : styles.grid}
      >
        {children}
      </section>
    </FigureRowsContext>
  );
}
