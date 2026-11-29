import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AccountYield } from "@/features/portfolio/account-yield/account-yield";
import { fakeApi } from "@/testing/fake-api";
import { hideAmounts } from "@/testing/privacy";
import { renderWithProviders } from "@/testing/render-app";

const line = vi.hoisted(() => ({ negative: false }));
const read = vi.hoisted((): { report: Record<string, unknown> } => ({
  report: {},
}));

vi.mock("@/features/portfolio/account-yield/use-account-yield", () => ({
  useAccountYield: () => read.report,
}));

vi.mock("@/features/portfolio/model/yield-figures", () => ({
  yieldLine: () => ({ primary: "FIGURE", negative: line.negative }),
}));

function figureTone(): string {
  return screen.getByText("FIGURE").getAttribute("data-tone") ?? "inherit";
}

describe("AccountYield", () => {
  beforeEach(() => {
    localStorage.clear();
    read.report = {};
  });

  it.each([false, true])(
    "RR7: ends the muted line with approx. when a price is old (compact %s)",
    (compact) => {
      read.report = {
        stale_prices: [
          {
            instrument: "MXRF11",
            valued_on: "2026-09-01",
            priced_on: "2026-08-01",
          },
        ],
      };
      renderWithProviders(
        <AccountYield accountId="a" date="2026-10-01" compact={compact} />,
        { fetch: fakeApi({}) },
      );

      expect(screen.getByText(/approx\./u)).toBeInTheDocument();
    },
  );

  it("RR7: writes no approx. without an old price", () => {
    renderWithProviders(<AccountYield accountId="a" date="2026-10-01" />, {
      fetch: fakeApi({}),
    });

    expect(screen.queryByText(/approx\./u)).toBeNull();
  });

  it.each([
    ["a positive yield", false, "success"],
    ["a negative yield", true, "danger"],
  ] as const)("reads %s", (_name, negative, tone) => {
    line.negative = negative;
    renderWithProviders(<AccountYield accountId="a" date="2026-10-01" />, {
      fetch: fakeApi({}),
    });

    expect(figureTone()).toBe(tone);
  });

  it("keeps the text's own tone when the amounts are hidden", () => {
    hideAmounts();
    line.negative = false;
    renderWithProviders(<AccountYield accountId="a" date="2026-10-01" />, {
      fetch: fakeApi({}),
    });

    expect(figureTone()).toBe("inherit");
  });
});
