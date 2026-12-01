import { describe, expect, it } from "vitest";

import type { MoneySegment } from "@/i18n/format";
import { summaryParts } from "@/ui/money/summary-parts";

describe("summaryParts", () => {
  it.each(cases)("$name", ({ segments, signed, expected }) => {
    expect(summaryParts(segments, signed)).toEqual(expected);
  });
});

const brl: MoneySegment[] = [
  { kind: "symbol", text: "R$" },
  { kind: "literal", text: " " },
  { kind: "integer", text: "3.045" },
  { kind: "fraction", text: ",49" },
];

const negative: MoneySegment[] = [
  { kind: "sign", text: "−" },
  { kind: "symbol", text: "R$" },
  { kind: "literal", text: " " },
  { kind: "integer", text: "1.204" },
  { kind: "fraction", text: ",50" },
];

const cases = [
  {
    name: "draws the symbol and the cents as units and the whole units as text",
    segments: brl,
    signed: false,
    expected: [
      { unit: true, text: "R$" },
      { unit: false, text: " " },
      { unit: false, text: "3.045" },
      { unit: true, text: ",49" },
    ],
  },
  {
    name: "writes the minus against the digits, after the symbol",
    segments: negative,
    signed: false,
    expected: [
      { unit: true, text: "R$" },
      { unit: false, text: " " },
      { unit: false, text: "−1.204" },
      { unit: true, text: ",50" },
    ],
  },
  {
    name: "writes a plus before a positive signed amount",
    segments: brl,
    signed: true,
    expected: [
      { unit: true, text: "R$" },
      { unit: false, text: " " },
      { unit: false, text: "+3.045" },
      { unit: true, text: ",49" },
    ],
  },
];
