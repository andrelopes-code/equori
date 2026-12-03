import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { setViewport } from "@/testing/viewport";
import { usePickerOpenOn } from "@/ui/form-fields/use-picker-open-on";

describe("usePickerOpenOn", () => {
  afterEach(() => {
    setViewport(1440);
  });

  it("opens a picker on focus under a mouse", () => {
    setViewport(1440);

    const { result } = renderHook(() => usePickerOpenOn());

    expect(result.current).toBe("focus");
  });

  it("opens a picker on its click under a finger (Slotted #267)", () => {
    setViewport(390, "coarse");

    const { result } = renderHook(() => usePickerOpenOn());

    expect(result.current).toBe("input");
  });
});
