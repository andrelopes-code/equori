import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import { formatDate } from "@/i18n/format";
import { fakeApi } from "@/testing/fake-api";
import { renderWithProviders } from "@/testing/render-app";

import { StalePricesNotice } from "@/features/portfolio/results/stale-prices-notice/stale-prices-notice";

function stale(instrument: string) {
  return { instrument, valued_on: "2026-02-10", priced_on: "2026-01-06" };
}

function itemText(instrument: string): string {
  return catalogEn["portfolio.stalePrices.item"]
    .replace("{instrument}", instrument)
    .replace("{pricedOn}", formatDate("2026-01-06", "en"))
    .replace("{valuedOn}", formatDate("2026-02-10", "en"));
}

describe("StalePricesNotice", () => {
  it("RR4: draws nothing without an old price", () => {
    const { container } = renderWithProviders(
      <StalePricesNotice stale={[]} />,
      { fetch: fakeApi({}) },
    );

    expect(container.querySelector('[data-ui="alert"]')).toBeNull();
  });

  it("RR4: names one asset with the singular sentence", () => {
    renderWithProviders(<StalePricesNotice stale={[stale("MXRF11")]} />, {
      fetch: fakeApi({}),
    });

    expect(
      screen.getByText(catalogEn["portfolio.stalePrices.title"]),
    ).toBeInTheDocument();
    expect(
      screen.getByText(catalogEn["portfolio.stalePrices.one"]),
    ).toBeInTheDocument();
    expect(screen.getByText(itemText("MXRF11"))).toBeInTheDocument();
  });

  it("RR4: lists five assets and counts the rest", () => {
    const codes = [
      "AAAA3",
      "BBBB3",
      "CCCC3",
      "DDDD3",
      "EEEE3",
      "FFFF3",
      "GGGG3",
    ];
    renderWithProviders(<StalePricesNotice stale={codes.map(stale)} />, {
      fetch: fakeApi({}),
    });

    expect(
      screen.getByText(
        catalogEn["portfolio.stalePrices.other"].replace("{count}", "7"),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(itemText("EEEE3"))).toBeInTheDocument();
    expect(screen.queryByText(itemText("FFFF3"))).toBeNull();
    expect(
      screen.getByText(
        catalogEn["portfolio.stalePrices.rest"].replace("{rest}", "2"),
      ),
    ).toBeInTheDocument();
  });
});
