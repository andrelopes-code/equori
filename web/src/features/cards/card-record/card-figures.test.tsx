import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { components } from "@/api/schema.gen";
import { CardFigures } from "@/features/cards/card-record/card-figures";
import { catalogEn } from "@/i18n/catalog.en";
import { fakeApi } from "@/testing/fake-api";
import { renderWithProviders } from "@/testing/render-app";
import { setViewport } from "@/testing/viewport";

const card: components["schemas"]["Account"] = {
  id: "card",
  name: "Card",
  class: "liability",
  kind: "credit_card",
  currency: "BRL",
  opened_on: "2026-01-01",
  yield_mode: "none",
  excluded_from_liquidity: false,
  card: {
    credit_limit: { amount: 800000, currency: "BRL" },
    available_limit: { amount: 550000, currency: "BRL" },
  },
};

// On a phone the statements tab leads with the open statement or the one to pay, so the figures
// keep the free limit and the committed installments only (spec 2026-12-01-phone-statements-design,
// PS8).
describe("CardFigures", () => {
  afterEach(() => {
    setViewport(1440);
  });

  it.each(cases)(
    "draws $labels.length figures at $width px",
    ({ width, labels }) => {
      setViewport(width);

      renderFigures();

      const figures = screen.getByRole("region", {
        name: catalogEn["card.figures"],
      });

      expect(within(figures).getAllByRole("group").map(nameOf)).toEqual(labels);
    },
  );
});

const all = [
  catalogEn["card.figure.current"],
  catalogEn["card.figure.next"],
  catalogEn["cards.figure.available"],
  catalogEn["card.figure.committed"],
];

const cases = [
  { width: 1440, labels: all },
  { width: 390, labels: all.slice(2) },
];

function nameOf(group: HTMLElement): string {
  const id = group.getAttribute("aria-labelledby") ?? "";

  return document.getElementById(id)?.textContent ?? "";
}

function renderFigures() {
  return renderWithProviders(
    <CardFigures
      account={card}
      current={undefined}
      unpaid={[]}
      committed={{ amount: 157080, currency: "BRL" }}
      loading={false}
      scale={() => 2}
    />,
    { fetch: fakeApi({}) },
  );
}
