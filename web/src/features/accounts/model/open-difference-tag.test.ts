import { describe, expect, it } from "vitest";

import { openDifferenceTag } from "@/features/accounts/model/open-difference-tag";
import { catalogEn } from "@/i18n/catalog.en";
import type { TFunction } from "@/i18n/i18n-provider";

const t: TFunction = (key, values = {}) =>
  Object.entries(values).reduce<string>(
    (text, [name, value]) => text.replace(`{${name}}`, String(value)),
    catalogEn[key],
  );

describe("openDifferenceTag", () => {
  it.each([
    { amount: -1000, text: "Difference of X" },
    { amount: 0, text: "To reconcile" },
  ])("reads $text for a difference of $amount", ({ amount, text }) => {
    const open = {
      assertion_id: "a9",
      date: "2026-10-15",
      difference: { amount, currency: "BRL" },
    };

    expect(openDifferenceTag(open, () => "X", t)).toBe(text);
  });
});
