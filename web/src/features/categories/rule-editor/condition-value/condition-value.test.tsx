import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ConditionValue } from "@/features/categories/rule-editor/condition-value/condition-value";
import type { RuleCondition } from "@/features/categories/rule-editor/rule-draft";
import { catalogEn } from "@/i18n/catalog.en";
import { I18nProvider } from "@/i18n/i18n-provider";

describe("ConditionValue", () => {
  // Property account design PA1 (A259): a rule condition names the kind property.
  it("offers the kind property for an account kind condition", async () => {
    render(
      <I18nProvider locale={{ language: "en", region: "US" }}>
        <ConditionValue
          condition={{
            field: "account_kind",
            operator: "equals",
            value: "checking",
          }}
          onChange={() => undefined}
          payees={[]}
          accounts={[]}
          currency="BRL"
          scale={2}
          invalid={false}
        />
      </I18nProvider>,
    );

    await userEvent.click(screen.getByRole("combobox"));

    expect(
      await screen.findByRole("option", { name: catalogEn["kind.property"] }),
    ).toBeInTheDocument();
  });

  // Characterization of each field's control before the reorganization of 2026-12-04.
  it("writes the typed text of a description condition", async () => {
    const onChange = renderValue({
      field: "description",
      operator: "contains",
      value: "",
    });

    await userEvent.type(screen.getByRole("textbox", { name: "Value" }), "x");

    expect(onChange).toHaveBeenLastCalledWith("x");
  });

  it("shows the pattern placeholder for a regex condition", () => {
    renderValue({ field: "description", operator: "regex", value: "" });

    expect(screen.getByPlaceholderText("(?i)^(uber|99)")).toBeInTheDocument();
  });

  it("writes the chosen payee of a payee condition", async () => {
    const onChange = renderValue({
      field: "payee",
      operator: "equals",
      value: null,
    });

    await userEvent.click(screen.getByRole("combobox", { name: "Value" }));
    await userEvent.click(await screen.findByRole("option", { name: "Ana" }));

    expect(onChange).toHaveBeenLastCalledWith("p1");
  });

  it("writes the chosen payees of a payee list condition", async () => {
    const onChange = renderValue({
      field: "payee",
      operator: "in_list",
      value: [],
    });

    await userEvent.click(screen.getByRole("combobox", { name: "Value" }));
    await userEvent.click(await screen.findByRole("option", { name: "Ana" }));

    expect(onChange).toHaveBeenLastCalledWith(["p1"]);
  });

  it("writes the chosen origin of a source condition", async () => {
    const onChange = renderValue({
      field: "source",
      operator: "equals",
      value: null,
    });

    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(
      await screen.findByRole("option", { name: "Imported" }),
    );

    expect(onChange).toHaveBeenLastCalledWith("import");
  });

  it("offers the weekdays for a weekday condition", async () => {
    renderValue({ field: "weekday", operator: "equals", value: null });

    await userEvent.click(screen.getByRole("combobox"));

    expect(
      await screen.findByRole("option", { name: "Friday" }),
    ).toBeInTheDocument();
  });

  it("writes one bound of an amount range and keeps the other", async () => {
    const low = { amount: 100, currency: "BRL" };
    const onChange = renderValue({
      field: "amount",
      operator: "between",
      value: [low, null],
    });

    const to = screen.getByRole("spinbutton", { name: "To" });

    await userEvent.type(to, "5");
    await userEvent.tab();

    expect(onChange).toHaveBeenLastCalledWith([
      low,
      { amount: 0, currency: "BRL" },
    ]);
  });

  it("writes the amount of an amount condition", async () => {
    const onChange = renderValue({
      field: "absolute_amount",
      operator: "equals",
      value: null,
    });

    await userEvent.type(
      screen.getByRole("spinbutton", { name: "Value" }),
      "7",
    );
    await userEvent.tab();

    expect(onChange).toHaveBeenLastCalledWith({
      amount: 0,
      currency: "BRL",
    });
  });

  it("writes one bound of a day range and keeps the other", async () => {
    const onChange = renderValue({
      field: "day_of_month",
      operator: "between",
      value: [3, null],
    });

    await userEvent.type(screen.getByRole("spinbutton", { name: "To" }), "9");
    await userEvent.tab();

    expect(onChange).toHaveBeenLastCalledWith([3, 9]);
  });

  it("writes days of a day list as numbers", async () => {
    const onChange = renderValue({
      field: "day_of_month",
      operator: "in_list",
      value: [3],
    });

    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(await screen.findByRole("option", { name: "9" }));

    expect(onChange).toHaveBeenLastCalledWith([3, 9]);
  });

  it("switches an installment condition", async () => {
    const onChange = renderValue({
      field: "installment",
      operator: "equals",
      value: false,
    });

    await userEvent.click(
      screen.getByRole("switch", { name: "is not an installment" }),
    );

    expect(onChange).toHaveBeenLastCalledWith(true);
  });
});

function renderValue(condition: RuleCondition) {
  const onChange = vi.fn();

  render(
    <I18nProvider locale={{ language: "en", region: "US" }}>
      <ConditionValue
        condition={condition}
        onChange={onChange}
        payees={[{ value: "p1", label: "Ana" }]}
        accounts={[]}
        currency="BRL"
        scale={2}
        invalid={false}
      />
    </I18nProvider>,
  );

  return onChange;
}
