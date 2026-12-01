import { createContext } from "react";

// Whether the FigureCards below draw as rows of the phone panel instead of stat cards (spec
// 2026-12-01-phone-figures-design, PF1). Only FigureGrid provides it.
export const FigureRowsContext = createContext(false);
