import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { I18nProvider } from "@/i18n/i18n-provider";
import { PrivacyProvider } from "@/privacy/privacy-provider";
import { setViewport } from "@/testing/viewport";
import { FigureCard } from "@/ui/display/figure-card";
import { FigureGrid } from "@/ui/display/figure-grid";

// Spec 2026-12-01-phone-figures-design, PF1 to PF7.
describe("FigureGrid", () => {
  afterEach(() => {
    setViewport(1440);
  });

  it("draws stat cards on a desk (PF1)", () => {
    setViewport(1440);

    renderFigures();

    const figures = screen.getByRole("region", { name: "Cards" });

    expect(figures.querySelectorAll('[data-ui="stat-card"]')).toHaveLength(3);
  });

  it("draws the figures as one StatCardGroup panel on a phone (PF1)", () => {
    setViewport(390);

    renderFigures();

    const figures = screen.getByRole("region", { name: "Cards" });

    expect(figures.querySelectorAll('[data-form="panel"]')).toHaveLength(1);
    expect(within(figures).getAllByRole("group")).toHaveLength(3);
  });

  it("writes the label, the value and the note of a row (PF3)", () => {
    setViewport(390);

    renderFigures();

    const open = screen.getByRole("group", { name: "Open" });

    expect(open).toHaveTextContent("$3,045.49");
    expect(open).toHaveTextContent("Purchases going into the statements now");
  });

  it("marks a figure past a threshold (PF5)", () => {
    setViewport(390);

    renderFigures();

    expect(screen.getByRole("group", { name: "Due" })).toHaveAttribute(
      "data-attention",
      "danger",
    );
    expect(screen.getByRole("group", { name: "Open" })).not.toHaveAttribute(
      "data-attention",
    );
  });

  it.each(cases)(
    "writes a change of $delta with goodWhen $goodWhen as $text in the $tone tone (PF6)",
    ({ delta, goodWhen, trend, tone, text }) => {
      setViewport(390);

      renderChange(delta, goodWhen);

      const change = screen
        .getByRole("group", { name: "Net worth" })
        .querySelector("[data-trend]");

      expect(change).toHaveAttribute("data-trend", trend);
      expect(change).toHaveAttribute("data-tone", tone);
      expect(change).toHaveTextContent(text);
    },
  );

  it("keeps the label of a loading figure and marks it busy (PF7)", () => {
    setViewport(390);

    renderFigures({ loading: true });

    const open = screen.getByRole("group", { name: "Open" });

    expect(open).toHaveAttribute("aria-busy", "true");
    expect(open).not.toHaveTextContent("$3,045.49");
  });

  it("writes a dash for a figure with no value (PF7)", () => {
    setViewport(390);

    renderFigures({ empty: true });

    const open = screen.getByRole("group", { name: "Open" });

    expect(open).toHaveTextContent("—");
    expect(open).toHaveTextContent("Purchases going into the statements now");
  });
});

const cases = [
  {
    delta: 0.008,
    goodWhen: "up",
    trend: "up",
    tone: "success",
    text: "up +0.8%",
  },
  {
    delta: -0.073,
    goodWhen: "down",
    trend: "down",
    tone: "success",
    text: "down −7.3%",
  },
  {
    delta: -0.02,
    goodWhen: "up",
    trend: "down",
    tone: "danger",
    text: "down −2%",
  },
  {
    delta: 0,
    goodWhen: "up",
    trend: "flat",
    tone: "neutral",
    text: "unchanged 0%",
  },
] as const;

function renderFigures({ loading = false, empty = false } = {}) {
  const money = (amount: number) =>
    empty ? undefined : { money: { amount, currency: "USD" }, scale: 2 };
  return render(
    <Providers>
      <FigureGrid label="Cards">
        <FigureCard
          label="Open"
          value={money(304549)}
          note="Purchases going into the statements now"
          loading={loading}
        />
        <FigureCard
          label="Due"
          value={money(4818022)}
          note="3 open; overdue since 09/10/2026"
          attention="danger"
          loading={loading}
        />
        <FigureCard
          label="Available"
          value={money(3283538)}
          note="Of a total limit of $38,000.00"
          loading={loading}
        />
      </FigureGrid>
    </Providers>,
  );
}

function renderChange(delta: number, goodWhen: "up" | "down") {
  return render(
    <Providers>
      <FigureGrid label="Balances">
        <FigureCard
          label="Net worth"
          value={{ money: { amount: 25370490, currency: "USD" }, scale: 2 }}
          note="$249,261.04 on 11/01"
          delta={delta}
          goodWhen={goodWhen}
        />
      </FigureGrid>
    </Providers>,
  );
}

function Providers({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider locale={{ language: "en", region: "US" }}>
      <PrivacyProvider>{children}</PrivacyProvider>
    </I18nProvider>
  );
}
