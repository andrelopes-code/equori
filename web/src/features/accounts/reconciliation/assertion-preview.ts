import type { components } from "@/api/schema.gen";

type YieldMode = components["schemas"]["Account"]["yield_mode"];

export interface AssertionPreview {
  difference: number;
  kind: "reconciled" | "yield" | "open";
}

// What a typed balance will do once compared, as the server decides a manual assertion
// (domain.DecideAssertion and the yield start of decideAssertion). Amounts are minor units, signed
// as the API sends them.
export function previewAssertion(
  asserted: number,
  settled: number,
  yieldMode: YieldMode,
): AssertionPreview {
  const difference = asserted - settled;
  if (difference === 0) return { difference, kind: "reconciled" };

  // shortcut: a settled balance of zero stands for "no settled posting yet", where the server books
  // no yield; an account whose postings net to zero reads "open" here and yield on the server.
  // Upgrade to a dry-run endpoint when that case matters.
  if (difference > 0 && yieldMode === "auto" && settled !== 0)
    return { difference, kind: "yield" };

  return { difference, kind: "open" };
}
