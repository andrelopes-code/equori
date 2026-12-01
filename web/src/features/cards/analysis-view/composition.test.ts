import { describe, expect, it } from "vitest";

import { composition } from "@/features/cards/analysis-view/composition";

// Spec 2026-12-01-phone-statements-design, PS10.
describe("composition", () => {
  it("draws each part against the largest gross of the rows, credits hatched at the end", () => {
    const rows = composition([
      parts("nov", 124362, 105338, 2000, -106400),
      parts("oct", 133069, 105338, 0, 0),
    ]);

    // Gross: nov 231700, oct 238407, the scale.
    expect(rows[0]).toEqual({
      key: "nov",
      segments: [
        { part: "purchases", share: 52.2 },
        { part: "installments", share: 44.2 },
        { part: "charges", share: 0.8 },
      ],
      credit: { start: 52.6, share: 44.6 },
    });
    expect(rows[1]?.credit).toBeUndefined();
    expect(rows[1]?.segments.map((s) => s.share)).toEqual([55.8, 44.2]);
  });

  it("leaves out a part at zero and keeps a credit within the bar", () => {
    const [row] = composition([parts("dec", 0, 1000, 0, -3000)]);

    expect(row).toEqual({
      key: "dec",
      segments: [{ part: "installments", share: 100 }],
      credit: { start: 0, share: 100 },
    });
  });

  it("draws nothing for rows without a positive part", () => {
    expect(composition([parts("jan", 0, 0, 0, 0)])).toEqual([
      { key: "jan", segments: [], credit: undefined },
    ]);
  });
});

function parts(
  key: string,
  purchases: number,
  installments: number,
  charges: number,
  credits: number,
) {
  const money = (amount: number) => ({ amount, currency: "BRL" });
  return {
    key,
    purchases: money(purchases),
    installments: money(installments),
    charges: money(charges),
    credits: money(credits),
  };
}
