import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { AnalysisView } from "@/features/cards/analysis-view/analysis-view";
import { I18nProvider } from "@/i18n/i18n-provider";
import { PrivacyProvider } from "@/privacy/privacy-provider";
import { setViewport } from "@/testing/viewport";

// Spec 2026-12-01-phone-statements-design, PS10.
describe("AnalysisView on a phone", () => {
  afterEach(() => {
    setViewport(1440);
  });

  it("lists the months newest first, each with its total, and folds the table", () => {
    setViewport(390);

    renderView();

    const rows = within(
      screen.getByRole("list", { name: "Latest statements" }),
    ).getAllByRole("listitem");

    expect(rows.map((row) => row.textContent)).toEqual([
      "Nov 2026R$1,567.82",
      "Oct 2026R$1,654.89",
    ]);
    expect(
      screen.getByRole("button", { name: "See the amounts" }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("says every part of a month to a reader the bar does not serve", () => {
    setViewport(390);

    renderView();

    expect(
      screen.getByRole("img", {
        name: "Nov 2026, Purchases R$1,243.62, Earlier installments R$1,053.38, Charges R$20.00, Credits −R$749.18",
      }),
    ).toBeInTheDocument();
  });
});

function renderView() {
  const money = (amount: number) => ({ amount, currency: "BRL" });
  return render(
    <Providers>
      <AnalysisView
        title="Latest statements"
        label="Statement"
        orientation="vertical"
        scale={2}
        rows={[
          {
            key: "oct",
            name: "Oct 2026",
            purchases: money(133069),
            installments: money(105338),
            charges: money(0),
            credits: money(-72918),
            total: money(165489),
          },
          {
            key: "nov",
            name: "Nov 2026",
            purchases: money(124362),
            installments: money(105338),
            charges: money(2000),
            credits: money(-74918),
            total: money(156782),
          },
        ]}
      />
    </Providers>,
  );
}

function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale={{ language: "en", region: "US" }}>
      <PrivacyProvider>{children}</PrivacyProvider>
    </I18nProvider>
  );
}
