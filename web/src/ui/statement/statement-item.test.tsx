import { List } from "@slotted/react/list";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { fakeApi } from "@/testing/fake-api";
import { renderWithProviders } from "@/testing/render-app";
import { StatementItem } from "@/ui/statement/statement-item";

function renderItem(flag: string | undefined) {
  renderWithProviders(
    <List aria-label="Statement">
      <StatementItem
        mark={undefined}
        title="Padaria"
        struck={false}
        flag={flag}
        detail="Mercado · Nubank"
        amount="−R$ 12,00"
        note={undefined}
        onOpen={() => undefined}
        selection={undefined}
      />
    </List>,
    { fetch: fakeApi({}) },
  );
}

describe("StatementItem", () => {
  it("writes the detail alone when no state is flagged", () => {
    renderItem(undefined);

    expect(screen.getByText("Mercado · Nubank")).toBeInTheDocument();
  });

  it("writes the flag, a separator and the detail", () => {
    renderItem("Pending");

    expect(screen.getByText(/Pending · Mercado · Nubank/)).toBeInTheDocument();
  });

  // A span that clips inside the label sits in a line trimmed to the cap height, and cut the
  // ascenders, the accents and the descenders; the family's truncation clips the label's box.
  it("cuts its lines through the list item's own truncation", () => {
    renderItem(undefined);

    const row = screen.getByRole("listitem");
    expect(row).toHaveAttribute("data-truncate");
    expect(screen.getByText("Padaria")).toHaveAttribute("data-part", "label");
    expect(screen.getByText("Mercado · Nubank")).toHaveAttribute(
      "data-part",
      "description",
    );
  });
});
