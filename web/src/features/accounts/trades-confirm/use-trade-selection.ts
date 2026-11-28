import { useState } from "react";

// A273 NM10: the trades the owner marks as paid by the line, in the order marked.
export function useTradeSelection() {
  const [selected, setSelected] = useState<readonly string[]>([]);

  const toggle = (id: string, checked: boolean) => {
    setSelected((current) =>
      checked ? [...current, id] : current.filter((x) => x !== id),
    );
  };

  return { selected, toggle };
}
