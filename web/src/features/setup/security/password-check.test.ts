import { describe, expect, it } from "vitest";

import { passwordCheck } from "@/features/setup/security/password-check";

const current = "correct horse battery";
const next = "a new password of mine";

describe("passwordCheck", () => {
  it.each([
    ["accepts a valid draft", { current, next, repeat: next }, {}],
    [
      "refuses 11 characters",
      { current, next: "elevenchars", repeat: "elevenchars" },
      { next: "tooShort" },
    ],
    [
      "counts characters, not UTF-16 units",
      { current, next: "🔑".repeat(11), repeat: "🔑".repeat(11) },
      { next: "tooShort" },
    ],
    [
      "accepts 12 characters",
      { current, next: "twelve chars", repeat: "twelve chars" },
      {},
    ],
    [
      "refuses 257 characters",
      { current, next: "a".repeat(257), repeat: "a".repeat(257) },
      { next: "tooLong" },
    ],
    [
      "refuses the current password",
      { current, next: current, repeat: current },
      { next: "same" },
    ],
    [
      "refuses a different repetition",
      { current, next, repeat: `${next}!` },
      { repeat: "mismatch" },
    ],
  ])("%s", (_, draft, want) => {
    expect(passwordCheck(draft)).toEqual(want);
  });
});
