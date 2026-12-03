import { screen, waitFor } from "@testing-library/react";

// Workaround for Slotted issue #275: an entity picker keeps its previous answer on screen while the
// next query waits, and an answer that drops its section headings draws every option anew. An
// option found in the kept answer is gone when the test presses it. The option is read every
// 150 ms until the same element answers four times in a row: the next answer arrived within
// 410 ms of the last key in every run measured on 2026-12-03.
export async function findSettledOption(name: string | RegExp) {
  let last: HTMLElement | null = null;
  let reads = 0;

  return waitFor(
    () => {
      const option = screen.getByRole("option", { name });
      reads = option === last ? reads + 1 : 1;
      last = option;
      if (reads < 4) throw new Error("the option is not settled yet");

      return option;
    },
    { interval: 150, timeout: 3000 },
  );
}
