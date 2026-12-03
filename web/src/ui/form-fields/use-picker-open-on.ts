import { useMediaQuery } from "@/ui/runtime/use-media-query";

const touchQuery = "(pointer: coarse)";

// Workaround for Slotted issue #267: under a finger, the tap that focuses the field also clicks
// the backdrop of the sheet it opened, and the sheet closes. The field opens on its own click there.
export function usePickerOpenOn(): "focus" | "input" {
  return useMediaQuery(touchQuery) ? "input" : "focus";
}
