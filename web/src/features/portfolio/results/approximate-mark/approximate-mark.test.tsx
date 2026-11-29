import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import { formatDate } from "@/i18n/format";
import { fakeApi } from "@/testing/fake-api";
import { renderWithProviders } from "@/testing/render-app";

import { ApproximateMark } from "@/features/portfolio/results/approximate-mark/approximate-mark";

function stale(instrument: string) {
  return { instrument, valued_on: "2026-02-10", priced_on: "2026-01-06" };
}

function itemText(instrument: string): string {
  return catalogEn["portfolio.stalePrices.item"]
    .replace("{instrument}", instrument)
    .replace("{pricedOn}", formatDate("2026-01-06", "en"))
    .replace("{valuedOn}", formatDate("2026-02-10", "en"));
}

async function openMark() {
  await userEvent.click(
    screen.getByRole("button", {
      name: catalogEn["portfolio.stalePrices.about"],
    }),
  );
}

describe("ApproximateMark", () => {
  it("RR4: draws nothing without an old price", () => {
    const { container } = renderWithProviders(<ApproximateMark stale={[]} />, {
      fetch: fakeApi({}),
    });

    expect(container).toBeEmptyDOMElement();
  });

  it("RR4: writes the words and no alert; the help names one asset", async () => {
    const { container } = renderWithProviders(
      <ApproximateMark stale={[stale("MXRF11")]} />,
      { fetch: fakeApi({}) },
    );

    // The words join the muted line they follow: " · Approximate return".
    expect(container).toHaveTextContent(
      `· ${catalogEn["portfolio.stalePrices.title"]}`,
    );
    expect(container.querySelector('[data-ui="alert"]')).toBeNull();

    await openMark();

    expect(
      await screen.findByText(catalogEn["portfolio.stalePrices.one"]),
    ).toBeInTheDocument();
    expect(screen.getByText(itemText("MXRF11"))).toBeInTheDocument();
  });

  it("RR4: the help lists five assets and counts the rest", async () => {
    const codes = [
      "AAAA3",
      "BBBB3",
      "CCCC3",
      "DDDD3",
      "EEEE3",
      "FFFF3",
      "GGGG3",
    ];
    renderWithProviders(<ApproximateMark stale={codes.map(stale)} />, {
      fetch: fakeApi({}),
    });

    await openMark();

    expect(
      await screen.findByText(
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
