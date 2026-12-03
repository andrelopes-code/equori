import { useSyncExternalStore } from "react";

import { preference } from "@/theme/preference";

// system follows the operating system's reduced-motion setting, which the theme already reads;
// reduced shortens every transition of the theme whatever that setting says.
export type Motion = "system" | "reduced";

export const motions: readonly Motion[] = ["system", "reduced"];

// The value the theme itself writes under prefers-reduced-motion. The theme sets the two sheet
// durations in milliseconds, so they are cut here with the steps.
const properties = [
  ...["instant", "short", "medium", "long"].map(
    (step) => `--slotted-duration-${step}`,
  ),
  "--slotted-sheet-slide-duration",
  "--slotted-sheet-exit-duration",
];

export const motion = preference<Motion>(
  "equori.motion",
  motions,
  "system",
  (value) => {
    const root = document.documentElement.style;
    for (const property of properties) {
      if (value === motion.fallback) root.removeProperty(property);
      else root.setProperty(property, "1ms");
    }
  },
);

export function useMotion(): [Motion, (value: Motion) => void] {
  return [
    useSyncExternalStore(motion.subscribe, motion.snapshot),
    motion.apply,
  ];
}
